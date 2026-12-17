-- ===========================================================================
-- BillBook — migration 004: roles enforced in the database + admin delete
--
-- Run once in the Supabase SQL editor, AFTER 003. Safe to run again.
--
--   1. Write access now follows the role, exactly as the Settings page says:
--        admin       everything
--        accountant  invoices, bills, payments, customers, vendors, inventory, reminders
--        staff       invoices and customers only
--        viewer      read only
--      (before, anyone but a viewer could write to every table)
--   2. Admins (and platform admins) can permanently delete customers,
--      vendors, invoices, bills, products and payments, with their related
--      records, through the delete_* functions below.
-- ===========================================================================

-- 1. ------------------------------------------------------------ role checks
create or replace function can_edit(target_business uuid, area text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    case my_role(target_business)
      when 'admin'      then true
      when 'accountant' then area <> 'settings'
      when 'staff'      then area in ('sales', 'customers', 'audit')
      else false
    end, false);
$$;

do $$
declare
  r record;
begin
  -- table, area
  for r in select * from (values
    ('customers',         'customers'),
    ('invoices',          'sales'),
    ('vendors',           'purchases'),
    ('bills',             'purchases'),
    ('payments',          'money'),
    ('reminder_settings', 'money'),
    ('reminder_log',      'money'),
    ('products',          'purchases'),
    ('audit_log',         'audit')
  ) as t(tbl, area)
  loop
    execute format('drop policy if exists %I on %I', r.tbl || '_insert', r.tbl);
    execute format('create policy %I on %I for insert with check (can_edit(business_id, %L))', r.tbl || '_insert', r.tbl, r.area);
    if r.tbl <> 'audit_log' then
      execute format('drop policy if exists %I on %I', r.tbl || '_update', r.tbl);
      execute format('create policy %I on %I for update using (can_edit(business_id, %L)) with check (can_edit(business_id, %L))',
                     r.tbl || '_update', r.tbl, r.area, r.area);
    end if;
  end loop;
end $$;

drop policy if exists stock_adj_insert on stock_adjustments;
create policy stock_adj_insert on stock_adjustments
  for insert with check (can_edit(business_id, 'purchases'));

drop policy if exists invoice_items_write on invoice_items;
create policy invoice_items_write on invoice_items
  for all using (exists (select 1 from invoices i
    where i.id = invoice_items.invoice_id and can_edit(i.business_id, 'sales')))
  with check (exists (select 1 from invoices i
    where i.id = invoice_items.invoice_id and can_edit(i.business_id, 'sales')));

drop policy if exists bill_items_write on bill_items;
create policy bill_items_write on bill_items
  for all using (exists (select 1 from bills b
    where b.id = bill_items.bill_id and can_edit(b.business_id, 'purchases')))
  with check (exists (select 1 from bills b
    where b.id = bill_items.bill_id and can_edit(b.business_id, 'purchases')));

drop policy if exists payment_allocations_write on payment_allocations;
create policy payment_allocations_write on payment_allocations
  for all using (exists (select 1 from payments p
    where p.id = payment_allocations.payment_id and can_edit(p.business_id, 'money')))
  with check (exists (select 1 from payments p
    where p.id = payment_allocations.payment_id and can_edit(p.business_id, 'money')));

drop policy if exists payments_delete_admin on payments;
create policy payments_delete_admin on payments
  for delete using (my_role(business_id) = 'admin' or is_platform_admin());

-- 2. ------------------------------------------------------- permanent delete
create or replace function can_delete(target_business uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(my_role(target_business) = 'admin', false) or is_platform_admin();
$$;

create or replace function delete_invoice(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare biz uuid;
begin
  select business_id into biz from invoices where id = p_id;
  if biz is null or not can_delete(biz) then raise exception 'Not permitted' using errcode = '42501'; end if;
  delete from payment_allocations where invoice_id = p_id;
  delete from invoices where id = p_id;
end $$;

create or replace function delete_bill(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare biz uuid;
begin
  select business_id into biz from bills where id = p_id;
  if biz is null or not can_delete(biz) then raise exception 'Not permitted' using errcode = '42501'; end if;
  delete from payment_allocations where bill_id = p_id;
  delete from bills where id = p_id;
end $$;

create or replace function delete_customer(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare biz uuid;
begin
  select business_id into biz from customers where id = p_id;
  if biz is null or not can_delete(biz) then raise exception 'Not permitted' using errcode = '42501'; end if;
  delete from payment_allocations where invoice_id in (select id from invoices where customer_id = p_id);
  delete from payments where direction = 'in' and party_id = p_id;
  delete from invoices where customer_id = p_id;
  delete from customers where id = p_id;
end $$;

create or replace function delete_vendor(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare biz uuid;
begin
  select business_id into biz from vendors where id = p_id;
  if biz is null or not can_delete(biz) then raise exception 'Not permitted' using errcode = '42501'; end if;
  delete from payment_allocations where bill_id in (select id from bills where vendor_id = p_id);
  delete from payments where direction = 'out' and party_id = p_id;
  delete from bills where vendor_id = p_id;
  delete from vendors where id = p_id;
end $$;

create or replace function delete_product(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare biz uuid;
begin
  select business_id into biz from products where id = p_id;
  if biz is null or not can_delete(biz) then raise exception 'Not permitted' using errcode = '42501'; end if;
  update invoice_items set product_id = null where product_id = p_id;
  update bill_items set product_id = null where product_id = p_id;
  delete from stock_adjustments where product_id = p_id;
  delete from products where id = p_id;
end $$;

-- Platform admin only: remove a whole business and everything in it.
create or replace function admin_delete_business(p_business uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'Not permitted' using errcode = '42501'; end if;
  delete from payment_allocations where payment_id in (select id from payments where business_id = p_business);
  delete from stock_adjustments where business_id = p_business;
  delete from businesses where id = p_business;
end $$;

do $$
declare f text;
begin
  foreach f in array array['delete_invoice(uuid)','delete_bill(uuid)','delete_customer(uuid)','delete_vendor(uuid)',
                           'delete_product(uuid)','admin_delete_business(uuid)','can_edit(uuid,text)','can_delete(uuid)']
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
