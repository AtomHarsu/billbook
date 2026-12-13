-- ===========================================================================
-- BillBook — migration 002
--
-- Run this once in the Supabase SQL editor, AFTER schema.sql. It is safe to
-- run again: every statement checks before it changes anything.
--
--   1. Fixes company-logo upload (storage policies were incomplete)
--   2. Adds the digital-signature column
--   3. Stops the last admin of a business from being demoted or deactivated,
--      and repairs any business that is already locked out
--   4. Adds free-trial invoice limits, changeable per business
--   5. Adds platform administrators (the people who run BillBook itself)
--   6. Adds inventory: products, stock adjustments, purchase-bill stock lines
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Logo / signature storage
--
-- The app uploads with "upsert", which Postgres runs as INSERT ... ON CONFLICT
-- DO UPDATE. That needs SELECT permission on storage.objects as well, and the
-- business-logos bucket only had INSERT and UPDATE policies, so every upload
-- failed with "new row violates row-level security policy".
-- ---------------------------------------------------------------------------
drop policy if exists "logos are readable by the business" on storage.objects;
create policy "logos are readable by the business"
  on storage.objects for select
  using (
    bucket_id = 'business-logos'
    and (storage.foldername(name))[1] in (select my_business_ids()::text)
  );

drop policy if exists "logos are deletable by the business" on storage.objects;
create policy "logos are deletable by the business"
  on storage.objects for delete
  using (
    bucket_id = 'business-logos'
    and (storage.foldername(name))[1] in (select my_business_ids()::text)
  );

-- Re-create the update policy with a WITH CHECK so a replaced file stays
-- inside the business's own folder.
drop policy if exists "logos are updatable by the business" on storage.objects;
create policy "logos are updatable by the business"
  on storage.objects for update
  using (
    bucket_id = 'business-logos'
    and (storage.foldername(name))[1] in (select my_business_ids()::text)
  )
  with check (
    bucket_id = 'business-logos'
    and (storage.foldername(name))[1] in (select my_business_ids()::text)
  );


-- ---------------------------------------------------------------------------
-- 2. Digital signature (stored in the same public bucket as the logo, because
--    it prints on invoices that are shared with customers)
-- ---------------------------------------------------------------------------
alter table businesses add column if not exists signature_url text;


-- ---------------------------------------------------------------------------
-- 3. Never lose the last admin
--
-- An admin who changed their own role to Viewer could not change it back,
-- because only an admin may edit roles. Two protections:
--   a) a trigger refusing to demote / deactivate the last active admin
--   b) a one-time repair that promotes the owner of any business that is
--      already left with no admin
-- ---------------------------------------------------------------------------

-- (b) first, so the trigger below never gets in the way of the repair.
update business_users bu
   set role = 'admin', active = true
 where bu.id in (
         select distinct on (u.business_id) u.id
           from business_users u
           join businesses b on b.id = u.business_id
          where not exists (
                  select 1 from business_users a
                   where a.business_id = u.business_id
                     and a.role = 'admin' and a.active)
          order by u.business_id,
                   (lower(u.email) = lower(coalesce(b.email, ''))) desc,
                   u.created_at
       );

-- (a)
create or replace function protect_last_admin()
returns trigger
language plpgsql
as $$
begin
  if old.role = 'admin' and old.active
     and (new.role <> 'admin' or not new.active)
     and not exists (
         select 1 from business_users
          where business_id = old.business_id and id <> old.id
            and role = 'admin' and active) then
    raise exception 'LAST_ADMIN: a business must keep at least one active admin'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- UPDATE only: deleting a whole business (which cascades to its users) must
-- still work, and the app has no way to delete a user row.
drop trigger if exists business_users_keep_admin on business_users;
create trigger business_users_keep_admin
  before update on business_users
  for each row execute function protect_last_admin();


-- ---------------------------------------------------------------------------
-- 4. Platform administrators
--
-- These are the people who run BillBook itself (not the admin of any one
-- business). They can see every business, change its invoice limit, and
-- restore a locked-out admin. Add yourself once — see the bottom of this file.
-- ---------------------------------------------------------------------------
create table if not exists platform_admins (
  email text primary key
);
alter table platform_admins enable row level security;
-- No policies on purpose: nobody can read or write the table through the API.
-- The functions below are the only way in.

create or replace function is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from platform_admins
     where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function is_platform_admin() from public, anon;
grant execute on function is_platform_admin() to authenticated;


-- ---------------------------------------------------------------------------
-- 5. Free-trial invoice limits
--
-- businesses.invoice_limit: how many invoices a business may create in total.
-- NULL means unlimited. New businesses start at 25; businesses that already
-- exist are left unlimited, so nobody is cut off by this migration.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_name = 'businesses' and column_name = 'invoice_limit') then
    alter table businesses add column invoice_limit integer default 25 check (invoice_limit is null or invoice_limit >= 0);
    update businesses set invoice_limit = null;   -- existing businesses: unlimited
  end if;
end $$;

-- Drafts and cancelled invoices count: they used a number and a row.
create or replace function invoice_quota_ok(target_business uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select b.invoice_limit is null
            or (select count(*) from invoices i where i.business_id = b.id) < b.invoice_limit
       from businesses b where b.id = target_business),
    true);
$$;

create or replace function enforce_invoice_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not invoice_quota_ok(new.business_id) then
    raise exception 'INVOICE_LIMIT_REACHED: this account has used all of its invoices'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists invoices_limit on invoices;
create trigger invoices_limit
  before insert on invoices
  for each row execute function enforce_invoice_limit();

-- Check the limit before a number is handed out, so a refused invoice does
-- not burn an invoice number.
create or replace function next_invoice_no(target_business uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  pfx text;
  n   integer;
begin
  if target_business in (select my_business_ids()) and not invoice_quota_ok(target_business) then
    raise exception 'INVOICE_LIMIT_REACHED: this account has used all of its invoices'
      using errcode = 'P0001';
  end if;

  update businesses
     set next_invoice_no = next_invoice_no + 1
   where id = target_business
     and target_business in (select my_business_ids())
  returning invoice_prefix, next_invoice_no - 1 into pfx, n;

  if pfx is null then
    raise exception 'Business not found or not permitted';
  end if;
  return pfx || '-' || lpad(n::text, 4, '0');
end;
$$;

-- A business admin can edit their own business row, so the limit has to be
-- protected from them: only a platform admin (or the SQL editor) may change it.
create or replace function protect_invoice_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.invoice_limit is distinct from old.invoice_limit
     and auth.uid() is not null
     and not is_platform_admin() then
    raise exception 'Only a BillBook administrator can change the invoice limit'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists businesses_protect_limit on businesses;
create trigger businesses_protect_limit
  before update on businesses
  for each row execute function protect_invoice_limit();

-- Platform admin: every business with its usage.
create or replace function admin_list_businesses()
returns table (
  id uuid,
  business_name text,
  owner_name text,
  email text,
  mobile text,
  created_at timestamptz,
  invoice_limit integer,
  invoice_count bigint,
  user_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not is_platform_admin() then
    raise exception 'Not permitted' using errcode = '42501';
  end if;
  return query
    select b.id, b.business_name, b.owner_name, b.email, b.mobile, b.created_at,
           b.invoice_limit,
           (select count(*) from invoices i where i.business_id = b.id),
           (select count(*) from business_users u where u.business_id = b.id and u.active)
      from businesses b
     order by b.created_at desc;
end;
$$;

create or replace function admin_set_invoice_limit(p_business uuid, p_limit integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_platform_admin() then
    raise exception 'Not permitted' using errcode = '42501';
  end if;
  if p_limit is not null and p_limit < 0 then
    raise exception 'The limit cannot be negative';
  end if;
  update businesses set invoice_limit = p_limit where id = p_business;
end;
$$;

-- Platform admin: the people of one business, so a locked-out admin can be restored.
create or replace function admin_list_users(p_business uuid)
returns table (id uuid, name text, email text, role user_role, active boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not is_platform_admin() then
    raise exception 'Not permitted' using errcode = '42501';
  end if;
  return query
    select u.id, u.name, u.email, u.role, u.active
      from business_users u
     where u.business_id = p_business
     order by u.created_at;
end;
$$;

create or replace function admin_set_user_role(p_user uuid, p_role user_role)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_platform_admin() then
    raise exception 'Not permitted' using errcode = '42501';
  end if;
  -- Reactivating is part of restoring access, and may only make a business safer.
  update business_users set role = p_role, active = true where id = p_user;
end;
$$;

revoke all on function admin_list_businesses() from public, anon;
revoke all on function admin_set_invoice_limit(uuid, integer) from public, anon;
revoke all on function admin_list_users(uuid) from public, anon;
revoke all on function admin_set_user_role(uuid, user_role) from public, anon;
grant execute on function admin_list_businesses() to authenticated;
grant execute on function admin_set_invoice_limit(uuid, integer) to authenticated;
grant execute on function admin_list_users(uuid) to authenticated;
grant execute on function admin_set_user_role(uuid, user_role) to authenticated;


-- ---------------------------------------------------------------------------
-- 6. Inventory
--
-- Stock on hand is never stored; the app works it out as
--   opening stock + purchase-bill stock lines + manual adjustments
--                 - quantities on sent (non-draft, non-cancelled) invoices
-- so editing or cancelling an invoice or bill can never leave stock wrong.
-- ---------------------------------------------------------------------------
create table if not exists products (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references businesses (id) on delete cascade,
  name           text not null,
  sku            text,
  hsn            text,
  unit           text not null default 'Nos',
  sale_rate      numeric(14,2) not null default 0,
  purchase_rate  numeric(14,2) not null default 0,
  gst_rate       numeric(5,2) not null default 18,
  opening_stock  numeric(14,3) not null default 0,
  reorder_level  numeric(14,3) not null default 0,
  active         boolean not null default true,
  created_at     timestamptz not null default now()
);
create index if not exists products_business_idx on products (business_id);
create unique index if not exists products_sku_idx
  on products (business_id, lower(sku)) where sku is not null and sku <> '';

create table if not exists stock_adjustments (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  product_id   uuid not null references products (id),
  adj_date     date not null default current_date,
  qty          numeric(14,3) not null check (qty <> 0),   -- + adds stock, - removes it
  reason       text,
  created_at   timestamptz not null default now(),
  created_by   uuid references business_users (id)
);
create index if not exists stock_adj_business_idx on stock_adjustments (business_id);
create index if not exists stock_adj_product_idx on stock_adjustments (product_id);

create table if not exists bill_items (
  id           uuid primary key default gen_random_uuid(),
  bill_id      uuid not null references bills (id) on delete cascade,
  product_id   uuid references products (id),
  description  text not null,
  qty          numeric(14,3) not null default 0
);
create index if not exists bill_items_bill_idx on bill_items (bill_id);

alter table invoice_items add column if not exists product_id uuid references products (id);

alter table products          enable row level security;
alter table stock_adjustments enable row level security;
alter table bill_items        enable row level security;

drop policy if exists products_select on products;
drop policy if exists products_insert on products;
drop policy if exists products_update on products;
create policy products_select on products
  for select using (business_id in (select my_business_ids()));
create policy products_insert on products
  for insert with check (can_write(business_id));
create policy products_update on products
  for update using (can_write(business_id)) with check (can_write(business_id));

-- Adjustments are a record, like payments: added, never edited.
drop policy if exists stock_adj_select on stock_adjustments;
drop policy if exists stock_adj_insert on stock_adjustments;
create policy stock_adj_select on stock_adjustments
  for select using (business_id in (select my_business_ids()));
create policy stock_adj_insert on stock_adjustments
  for insert with check (can_write(business_id));

drop policy if exists bill_items_select on bill_items;
drop policy if exists bill_items_write on bill_items;
create policy bill_items_select on bill_items
  for select using (exists (select 1 from bills b
    where b.id = bill_items.bill_id and b.business_id in (select my_business_ids())));
create policy bill_items_write on bill_items
  for all using (exists (select 1 from bills b
    where b.id = bill_items.bill_id and can_write(b.business_id)))
  with check (exists (select 1 from bills b
    where b.id = bill_items.bill_id and can_write(b.business_id)));


-- ---------------------------------------------------------------------------
-- LAST STEP — make yourself a platform admin (run once, with your own email):
--
--   insert into platform_admins (email) values ('you@example.com')
--   on conflict do nothing;
--
-- Then sign in with that email: an "Administration" entry appears in the menu.
-- ---------------------------------------------------------------------------
