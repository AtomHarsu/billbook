-- Migration 005: bank and UPI details a business prints on its invoices.
-- Run once in the Supabase SQL editor. Safe to run again.
alter table businesses add column if not exists bank_account_holder text;
alter table businesses add column if not exists bank_name           text;
alter table businesses add column if not exists bank_account_no     text;
alter table businesses add column if not exists bank_ifsc           text;
alter table businesses add column if not exists bank_branch         text;
alter table businesses add column if not exists upi_id              text;
