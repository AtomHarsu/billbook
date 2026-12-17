-- ===========================================================================
-- BillBook — migration 003: super-admin approval of new businesses
--
-- Run once in the Supabase SQL editor, AFTER 002. Safe to run again.
--
-- A business that signs up starts as 'pending'. Until a platform admin
-- approves it, nobody in that business can read or write any of its data
-- (enforced here in the database, not just in the app). Businesses that
-- already exist are approved, so nobody is locked out by this migration.
-- ===========================================================================

do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_name = 'businesses' and column_name = 'approval_status') then
    alter table businesses
      add column approval_status text not null default 'approved'
        check (approval_status in ('pending', 'approved', 'rejected', 'suspended')),
      add column approval_note   text,
      add column decided_at      timestamptz;
    -- existing businesses stay approved (default above); new ones start pending
    alter table businesses alter column approval_status set default 'pending';
  end if;
end $$;

-- Only members of an APPROVED business (or a platform admin) get access.
create or replace function my_business_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select u.business_id
    from business_users u
    join businesses b on b.id = u.business_id
   where u.auth_user_id = auth.uid()
     and u.active = true
     and (b.approval_status = 'approved' or is_platform_admin());
$$;

create or replace function my_role(target_business uuid)
returns user_role
language sql
stable
security definer
set search_path = public
as $$
  select u.role
    from business_users u
    join businesses b on b.id = u.business_id
   where u.auth_user_id = auth.uid()
     and u.business_id = target_business
     and u.active = true
     and (b.approval_status = 'approved' or is_platform_admin())
   limit 1;
$$;

-- What the signed-in person's business looks like even while it is not yet
-- approved, so the app can show "waiting for approval" / "declined".
create or replace function my_account_status()
returns table (business_id uuid, business_name text, approval_status text, approval_note text)
language sql
stable
security definer
set search_path = public
as $$
  select b.id, b.business_name, b.approval_status, b.approval_note
    from business_users u
    join businesses b on b.id = u.business_id
   where u.auth_user_id = auth.uid() and u.active = true
   limit 1;
$$;
revoke all on function my_account_status() from public, anon;
grant execute on function my_account_status() to authenticated;

-- A business admin can edit their own business row; the approval columns are
-- off limits to them.
create or replace function protect_approval()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.approval_status is distinct from old.approval_status
      or new.approval_note is distinct from old.approval_note
      or new.decided_at is distinct from old.decided_at)
     and auth.uid() is not null
     and not is_platform_admin() then
    raise exception 'Only a BillBook administrator can approve a business'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists businesses_protect_approval on businesses;
create trigger businesses_protect_approval
  before update on businesses
  for each row execute function protect_approval();

-- Platform admin: list now includes the approval state.
drop function if exists admin_list_businesses();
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
  user_count bigint,
  approval_status text,
  approval_note text,
  gstin text,
  state text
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
           (select count(*) from business_users u where u.business_id = b.id and u.active),
           b.approval_status, b.approval_note, b.gstin, b.state
      from businesses b
     order by (b.approval_status = 'pending') desc, b.created_at desc;
end;
$$;
revoke all on function admin_list_businesses() from public, anon;
grant execute on function admin_list_businesses() to authenticated;

create or replace function admin_set_approval(p_business uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_platform_admin() then
    raise exception 'Not permitted' using errcode = '42501';
  end if;
  if p_status not in ('pending', 'approved', 'rejected', 'suspended') then
    raise exception 'Unknown status';
  end if;
  update businesses
     set approval_status = p_status,
         approval_note = nullif(trim(coalesce(p_note, '')), ''),
         decided_at = now()
   where id = p_business;
end;
$$;
revoke all on function admin_set_approval(uuid, text, text) from public, anon;
grant execute on function admin_set_approval(uuid, text, text) to authenticated;
