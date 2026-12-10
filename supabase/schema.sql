-- ===========================================================================
-- BillBook — Supabase schema (Version 1)
--
-- Run this whole file once in the Supabase SQL editor.
-- It creates the tables, the multi-tenant Row Level Security policies, and
-- the helper functions the app needs.
--
-- Design notes
--   * Every business is one row in `businesses`. Every other table carries
--     business_id, and RLS allows a row only if the signed-in user belongs to
--     that business. One business can never read another's data.
--   * Money is numeric(14,2) — never float.
--   * Financial documents are never hard-deleted: invoices and bills get a
--     'cancelled' status instead. Only payments can be deleted, by an admin,
--     and the deletion is written to audit_log.
--   * Column names match the TypeScript types in lib/types.ts exactly.
-- ===========================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- businesses
create table if not exists businesses (
  id              uuid primary key default gen_random_uuid(),
  business_name   text not null,
  owner_name      text not null,
  mobile          text not null,
  email           text,
  address         text,
  gstin           text,
  pan             text,
  logo_url        text,
  state           text not null,
  country         text not null default 'India',
  fy_start        date not null,
  fy_end          date not null,
  invoice_prefix  text not null default 'INV',
  next_invoice_no integer not null default 1,
  receipt_prefix  text not null default 'RCPT',
  next_receipt_no integer not null default 1,
  voucher_prefix  text not null default 'PV',
  next_voucher_no integer not null default 1,
  default_terms   text,
  default_notes   text,
  created_at      timestamptz not null default now()
);

-- --------------------------------------------------------------------- users
-- One row per person who can sign in, linked to auth.users.
create type user_role as enum ('admin', 'accountant', 'staff', 'viewer');

create table if not exists business_users (
  id           uuid primary key default gen_random_uuid(),
  auth_user_id uuid references auth.users (id) on delete cascade,
  business_id  uuid not null references businesses (id) on delete cascade,
  name         text not null,
  email        text not null,
  mobile       text,
  role         user_role not null default 'staff',
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (business_id, email)
);

create index if not exists business_users_auth_idx on business_users (auth_user_id);
create index if not exists business_users_business_idx on business_users (business_id);

-- Helper: the businesses the caller belongs to. `stable` + security definer so
-- policies can call it without recursing into RLS on business_users.
create or replace function my_business_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select business_id
  from business_users
  where auth_user_id = auth.uid()
    and active = true;
$$;

create or replace function my_role(target_business uuid)
returns user_role
language sql
stable
security definer
set search_path = public
as $$
  select role
  from business_users
  where auth_user_id = auth.uid()
    and business_id = target_business
    and active = true
  limit 1;
$$;

-- ----------------------------------------------------------------- customers
create table if not exists customers (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references businesses (id) on delete cascade,
  name                text not null,
  contact_person      text,
  mobile              text not null,
  email               text,
  billing_address     text,
  gstin               text,
  state               text not null,
  opening_balance     numeric(14,2) not null default 0,
  payment_terms_days  integer not null default 30,
  reminders_enabled   boolean not null default true,
  active              boolean not null default true,
  created_at          timestamptz not null default now()
);
create index if not exists customers_business_idx on customers (business_id);
create index if not exists customers_name_idx on customers (business_id, lower(name));
create index if not exists customers_mobile_idx on customers (business_id, mobile);

-- ------------------------------------------------------------------- vendors
create table if not exists vendors (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references businesses (id) on delete cascade,
  name                text not null,
  contact_person      text,
  mobile              text not null,
  email               text,
  address             text,
  gstin               text,
  state               text not null,
  opening_balance     numeric(14,2) not null default 0,
  payment_terms_days  integer not null default 30,
  bank_details        text,
  reminders_enabled   boolean not null default true,
  active              boolean not null default true,
  created_at          timestamptz not null default now()
);
create index if not exists vendors_business_idx on vendors (business_id);

-- ------------------------------------------------------------------ invoices
create type invoice_status as enum
  ('draft', 'sent', 'partially_paid', 'paid', 'overdue', 'cancelled');

create table if not exists invoices (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references businesses (id) on delete cascade,
  invoice_no        text not null,
  invoice_date      date not null,
  due_date          date not null,
  customer_id       uuid not null references customers (id),
  is_igst           boolean not null default false,
  taxable_amount    numeric(14,2) not null default 0,
  cgst              numeric(14,2) not null default 0,
  sgst              numeric(14,2) not null default 0,
  igst              numeric(14,2) not null default 0,
  round_off         numeric(14,2) not null default 0,
  grand_total       numeric(14,2) not null default 0,
  terms             text,
  notes             text,
  status            invoice_status not null default 'draft',
  cancelled_reason  text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (business_id, invoice_no)
);
create index if not exists invoices_business_idx on invoices (business_id);
create index if not exists invoices_customer_idx on invoices (customer_id);
create index if not exists invoices_due_idx on invoices (business_id, due_date);

create table if not exists invoice_items (
  id            uuid primary key default gen_random_uuid(),
  invoice_id    uuid not null references invoices (id) on delete cascade,
  line_no       integer not null default 1,
  description   text not null,
  hsn           text,
  qty           numeric(14,3) not null default 1,
  rate          numeric(14,2) not null default 0,
  discount_pct  numeric(5,2) not null default 0,
  gst_rate      numeric(5,2) not null default 0
);
create index if not exists invoice_items_invoice_idx on invoice_items (invoice_id);

-- --------------------------------------------------------------------- bills
create type bill_status as enum
  ('unpaid', 'partially_paid', 'paid', 'overdue', 'cancelled');

create table if not exists bills (
  id                 uuid primary key default gen_random_uuid(),
  business_id        uuid not null references businesses (id) on delete cascade,
  vendor_id          uuid not null references vendors (id),
  vendor_invoice_no  text not null,
  bill_date          date not null,
  due_date           date not null,
  description        text,
  taxable_amount     numeric(14,2) not null default 0,
  gst_rate           numeric(5,2) not null default 0,
  gst_amount         numeric(14,2) not null default 0,
  total_amount       numeric(14,2) not null default 0,
  attachment_path    text,
  attachment_name    text,
  status             bill_status not null default 'unpaid',
  cancelled_reason   text,
  created_at         timestamptz not null default now(),
  unique (business_id, vendor_id, vendor_invoice_no)
);
create index if not exists bills_business_idx on bills (business_id);
create index if not exists bills_vendor_idx on bills (vendor_id);
create index if not exists bills_due_idx on bills (business_id, due_date);

-- ------------------------------------------------------------------ payments
create type payment_direction as enum ('in', 'out');
create type payment_mode as enum ('cash', 'upi', 'bank', 'cheque', 'other');

create table if not exists payments (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references businesses (id) on delete cascade,
  direction     payment_direction not null,
  party_id      uuid not null,           -- customers.id when 'in', vendors.id when 'out'
  voucher_no    text not null,
  payment_date  date not null,
  amount        numeric(14,2) not null check (amount > 0),
  mode          payment_mode not null,
  reference     text,
  remarks       text,
  created_at    timestamptz not null default now(),
  created_by    uuid references business_users (id),
  unique (business_id, voucher_no)
);
create index if not exists payments_business_idx on payments (business_id);
create index if not exists payments_party_idx on payments (party_id);
create index if not exists payments_date_idx on payments (business_id, payment_date);

-- One payment can settle several documents, and one document can receive
-- several payments: the allocation table is what makes both work.
create table if not exists payment_allocations (
  id          uuid primary key default gen_random_uuid(),
  payment_id  uuid not null references payments (id) on delete cascade,
  invoice_id  uuid references invoices (id) on delete restrict,
  bill_id     uuid references bills (id) on delete restrict,
  amount      numeric(14,2) not null check (amount > 0),
  -- exactly one target
  check ((invoice_id is null) <> (bill_id is null))
);
create index if not exists alloc_payment_idx on payment_allocations (payment_id);
create index if not exists alloc_invoice_idx on payment_allocations (invoice_id);
create index if not exists alloc_bill_idx on payment_allocations (bill_id);

-- An allocation can never exceed what the payment itself is worth.
create or replace function check_allocation_total()
returns trigger
language plpgsql
as $$
declare
  pay_amount numeric(14,2);
  alloc_sum  numeric(14,2);
begin
  select amount into pay_amount from payments where id = new.payment_id;
  select coalesce(sum(amount), 0) into alloc_sum
    from payment_allocations
    where payment_id = new.payment_id and id <> new.id;

  if alloc_sum + new.amount > pay_amount + 0.01 then
    raise exception 'Allocations (%) exceed the payment amount (%)',
      alloc_sum + new.amount, pay_amount;
  end if;
  return new;
end;
$$;

drop trigger if exists allocation_total_check on payment_allocations;
create trigger allocation_total_check
  before insert or update on payment_allocations
  for each row execute function check_allocation_total();

-- --------------------------------------------------------- reminder settings
create table if not exists reminder_settings (
  business_id       uuid primary key references businesses (id) on delete cascade,
  days_before       integer[] not null default '{7,3}',
  on_due_date       boolean not null default true,
  days_after        integer[] not null default '{1,7,15}',
  channel_in_app    boolean not null default true,
  channel_email     boolean not null default true,
  channel_push      boolean not null default true,
  channel_whatsapp  boolean not null default false
);

-- A row per reminder actually sent, so the scheduler never sends twice.
create table if not exists reminder_log (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  invoice_id   uuid references invoices (id) on delete cascade,
  bill_id      uuid references bills (id) on delete cascade,
  channel      text not null,
  sent_at      timestamptz not null default now(),
  days_out     integer not null
);
create index if not exists reminder_log_business_idx on reminder_log (business_id, sent_at);

-- ------------------------------------------------------------------ audit log
create table if not exists audit_log (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  at           timestamptz not null default now(),
  user_id      uuid references business_users (id),
  user_name    text not null,
  action       text not null,
  entity       text not null,
  detail       text
);
create index if not exists audit_business_idx on audit_log (business_id, at desc);

-- ===========================================================================
-- Row Level Security — a business can only ever see its own rows
-- ===========================================================================

alter table businesses          enable row level security;
alter table business_users      enable row level security;
alter table customers           enable row level security;
alter table vendors             enable row level security;
alter table invoices            enable row level security;
alter table invoice_items       enable row level security;
alter table bills               enable row level security;
alter table payments            enable row level security;
alter table payment_allocations enable row level security;
alter table reminder_settings   enable row level security;
alter table reminder_log        enable row level security;
alter table audit_log           enable row level security;

-- Who may write: everyone except viewers.
create or replace function can_write(target_business uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(my_role(target_business) in ('admin', 'accountant', 'staff'), false);
$$;

-- businesses: read your own; only an admin may change it. Rows are created by
-- register_business() below, never by a direct insert.
create policy businesses_select on businesses
  for select using (id in (select my_business_ids()));
create policy businesses_update on businesses
  for update using (my_role(id) = 'admin') with check (my_role(id) = 'admin');

-- business_users: see colleagues; only an admin may add or change them.
create policy business_users_select on business_users
  for select using (business_id in (select my_business_ids()));
create policy business_users_insert on business_users
  for insert with check (my_role(business_id) = 'admin');
create policy business_users_update on business_users
  for update using (my_role(business_id) = 'admin')
  with check (my_role(business_id) = 'admin');

-- Tables with a business_id: members read, everyone but viewers writes.
do $$
declare t text;
begin
  foreach t in array array['customers','vendors','invoices','bills','payments','reminder_settings','reminder_log']
  loop
    execute format('create policy %I on %I for select using (business_id in (select my_business_ids()))', t || '_select', t);
    execute format('create policy %I on %I for insert with check (can_write(business_id))', t || '_insert', t);
    execute format('create policy %I on %I for update using (can_write(business_id)) with check (can_write(business_id))', t || '_update', t);
  end loop;
end $$;

create policy audit_select on audit_log
  for select using (business_id in (select my_business_ids()));
create policy audit_insert on audit_log
  for insert with check (can_write(business_id));

-- Child tables inherit access through their parent.
create policy invoice_items_select on invoice_items
  for select using (exists (select 1 from invoices i
    where i.id = invoice_items.invoice_id and i.business_id in (select my_business_ids())));
create policy invoice_items_write on invoice_items
  for all using (exists (select 1 from invoices i
    where i.id = invoice_items.invoice_id and can_write(i.business_id)))
  with check (exists (select 1 from invoices i
    where i.id = invoice_items.invoice_id and can_write(i.business_id)));

create policy payment_allocations_select on payment_allocations
  for select using (exists (select 1 from payments p
    where p.id = payment_allocations.payment_id and p.business_id in (select my_business_ids())));
create policy payment_allocations_write on payment_allocations
  for all using (exists (select 1 from payments p
    where p.id = payment_allocations.payment_id and can_write(p.business_id)))
  with check (exists (select 1 from payments p
    where p.id = payment_allocations.payment_id and can_write(p.business_id)));

-- Financial records are not deleted. Invoices and bills have no delete policy
-- at all (so deletes are denied); only an admin may delete a payment entry,
-- and the app writes that to audit_log.
create policy payments_delete_admin on payments
  for delete using (my_role(business_id) = 'admin');

-- ===========================================================================
-- Sign-up and invitations
-- ===========================================================================

-- Creates the business, its first admin and its reminder settings in one
-- transaction, for the signed-in auth user.
create or replace function register_business(
  p_business_name text, p_owner_name text, p_mobile text, p_email text,
  p_state text, p_country text, p_fy_start date, p_fy_end date,
  p_gstin text default null, p_pan text default null, p_address text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  biz uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  if exists (select 1 from business_users where auth_user_id = auth.uid()) then
    raise exception 'This account already belongs to a business';
  end if;

  insert into businesses (business_name, owner_name, mobile, email, address, gstin, pan,
                          state, country, fy_start, fy_end, default_terms, default_notes)
  values (p_business_name, p_owner_name, p_mobile, p_email, p_address, p_gstin, p_pan,
          p_state, coalesce(p_country, 'India'), p_fy_start, p_fy_end,
          E'1. Payment due as per agreed terms.\n2. Interest @18% p.a. on delayed payments.',
          'Thank you for your business.')
  returning id into biz;

  insert into business_users (auth_user_id, business_id, name, email, mobile, role)
  values (auth.uid(), biz, p_owner_name, lower(p_email), p_mobile, 'admin');

  insert into reminder_settings (business_id) values (biz);
  return biz;
end;
$$;

-- An admin adds a teammate by email; when that person creates their password
-- they call this to attach their login to the waiting business_users row.
create or replace function claim_invite()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if auth.uid() is null then
    return 0;
  end if;
  update business_users
     set auth_user_id = auth.uid()
   where auth_user_id is null
     and active = true
     and lower(email) = lower(auth.jwt() ->> 'email');
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function register_business(text,text,text,text,text,text,date,date,text,text,text) from public, anon;
grant execute on function register_business(text,text,text,text,text,text,date,date,text,text,text) to authenticated;
revoke all on function claim_invite() from public, anon;
grant execute on function claim_invite() to authenticated;

-- ===========================================================================
-- Views the reports can read directly
-- ===========================================================================

create or replace view invoice_balances with (security_invoker = true) as
select
  i.id,
  i.business_id,
  i.invoice_no,
  i.customer_id,
  i.invoice_date,
  i.due_date,
  i.grand_total,
  coalesce(sum(a.amount), 0)                                   as received,
  i.grand_total - coalesce(sum(a.amount), 0)                   as balance,
  case
    when i.status in ('draft', 'cancelled')                    then i.status::text
    when coalesce(sum(a.amount), 0) >= i.grand_total - 0.01    then 'paid'
    when current_date > i.due_date                             then 'overdue'
    when coalesce(sum(a.amount), 0) > 0                        then 'partially_paid'
    else 'sent'
  end                                                          as derived_status
from invoices i
left join payment_allocations a on a.invoice_id = i.id
group by i.id;

create or replace view bill_balances with (security_invoker = true) as
select
  b.id,
  b.business_id,
  b.vendor_invoice_no,
  b.vendor_id,
  b.bill_date,
  b.due_date,
  b.total_amount,
  coalesce(sum(a.amount), 0)                                   as paid,
  b.total_amount - coalesce(sum(a.amount), 0)                  as balance,
  case
    when b.status = 'cancelled'                                then 'cancelled'
    when coalesce(sum(a.amount), 0) >= b.total_amount - 0.01   then 'paid'
    when current_date > b.due_date                             then 'overdue'
    when coalesce(sum(a.amount), 0) > 0                        then 'partially_paid'
    else 'unpaid'
  end                                                          as derived_status
from bills b
left join payment_allocations a on a.bill_id = b.id
group by b.id;

-- ===========================================================================
-- Atomic document numbering — no two invoices can take the same number
-- ===========================================================================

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

create or replace function next_receipt_no(target_business uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  pfx text;
  n   integer;
begin
  update businesses
     set next_receipt_no = next_receipt_no + 1
   where id = target_business
     and target_business in (select my_business_ids())
  returning receipt_prefix, next_receipt_no - 1 into pfx, n;

  if pfx is null then
    raise exception 'Business not found or not permitted';
  end if;
  return pfx || '-' || lpad(n::text, 4, '0');
end;
$$;

create or replace function next_voucher_no(target_business uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  pfx text;
  n   integer;
begin
  update businesses
     set next_voucher_no = next_voucher_no + 1
   where id = target_business
     and target_business in (select my_business_ids())
  returning voucher_prefix, next_voucher_no - 1 into pfx, n;

  if pfx is null then
    raise exception 'Business not found or not permitted';
  end if;
  return pfx || '-' || lpad(n::text, 4, '0');
end;
$$;

-- Keep invoices.updated_at honest.
create or replace function touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists invoices_touch on invoices;
create trigger invoices_touch before update on invoices
  for each row execute function touch_updated_at();

-- ===========================================================================
-- Storage bucket for vendor bill attachments and business logos
-- ===========================================================================
insert into storage.buckets (id, name, public)
values ('bill-attachments', 'bill-attachments', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('business-logos', 'business-logos', true)
on conflict (id) do nothing;

-- Files are stored under <business_id>/<filename>, so the first path segment
-- decides who can read them.
create policy "bill attachments are business scoped"
  on storage.objects for all
  using (
    bucket_id = 'bill-attachments'
    and (storage.foldername(name))[1] in (select my_business_ids()::text)
  )
  with check (
    bucket_id = 'bill-attachments'
    and (storage.foldername(name))[1] in (select my_business_ids()::text)
  );

create policy "logos are writable by the business"
  on storage.objects for insert
  with check (
    bucket_id = 'business-logos'
    and (storage.foldername(name))[1] in (select my_business_ids()::text)
  );
create policy "logos are updatable by the business"
  on storage.objects for update
  using (
    bucket_id = 'business-logos'
    and (storage.foldername(name))[1] in (select my_business_ids()::text)
  );
