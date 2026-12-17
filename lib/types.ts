// Core domain types for Nvoice.
// Field names are snake_case so they map 1:1 onto the Supabase tables
// defined in supabase/schema.sql.

export type UUID = string;

export type Role = "admin" | "accountant" | "staff" | "viewer";

export interface Business {
  id: UUID;
  business_name: string;
  owner_name: string;
  mobile: string;
  email?: string;
  address?: string;
  gstin?: string;
  pan?: string;
  logo_url?: string;
  /** Image of the authorised signatory's signature, printed on invoices. */
  signature_url?: string | null;
  /** How many invoices this account may create in total. null / undefined = unlimited. */
  invoice_limit?: number | null;
  state: string;
  country: string;
  fy_start: string; // ISO date, e.g. 2026-04-01
  fy_end: string;
  invoice_prefix: string;
  next_invoice_no: number;
  receipt_prefix: string;
  next_receipt_no: number;
  voucher_prefix: string;
  next_voucher_no: number;
  /** Where customers can pay: printed on invoices (see migration 005). */
  bank_account_holder?: string | null;
  bank_name?: string | null;
  bank_account_no?: string | null;
  bank_ifsc?: string | null;
  bank_branch?: string | null;
  upi_id?: string | null;
  default_terms?: string;
  default_notes?: string;
}

export interface User {
  id: UUID;
  business_id: UUID;
  name: string;
  email: string;
  mobile?: string;
  role: Role;
  active: boolean;
}

export interface Customer {
  id: UUID;
  business_id: UUID;
  name: string;
  contact_person?: string;
  mobile: string;
  email?: string;
  billing_address?: string;
  gstin?: string;
  state: string;
  opening_balance: number; // positive = customer owes us
  payment_terms_days: number;
  reminders_enabled: boolean;
  active: boolean;
  created_at: string;
}

export interface Vendor {
  id: UUID;
  business_id: UUID;
  name: string;
  contact_person?: string;
  mobile: string;
  email?: string;
  address?: string;
  gstin?: string;
  state: string;
  opening_balance: number; // positive = we owe vendor
  payment_terms_days: number;
  bank_details?: string;
  reminders_enabled: boolean;
  active: boolean;
  created_at: string;
}

export type InvoiceStatus =
  | "draft"
  | "sent"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled";

export interface InvoiceItem {
  id: UUID;
  /** Set when the line was picked from the inventory; drives stock on hand. */
  product_id?: UUID;
  description: string;
  hsn?: string;
  qty: number;
  rate: number;
  discount_pct: number;
  gst_rate: number;
}

export interface Invoice {
  id: UUID;
  business_id: UUID;
  invoice_no: string;
  invoice_date: string; // ISO date
  due_date: string;
  customer_id: UUID;
  items: InvoiceItem[];
  /** true when customer state differs from business state -> IGST */
  is_igst: boolean;
  taxable_amount: number;
  cgst: number;
  sgst: number;
  igst: number;
  round_off: number;
  grand_total: number;
  terms?: string;
  notes?: string;
  status: InvoiceStatus;
  cancelled_reason?: string;
  created_at: string;
  updated_at: string;
}

export type BillStatus =
  | "unpaid"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled";

export interface Bill {
  id: UUID;
  business_id: UUID;
  vendor_id: UUID;
  vendor_invoice_no: string;
  bill_date: string;
  due_date: string;
  description?: string;
  taxable_amount: number;
  gst_rate: number;
  gst_amount: number;
  total_amount: number;
  attachment_path?: string;
  attachment_name?: string;
  /** Stock received on this bill (only lines linked to a product change stock). */
  items?: BillItem[];
  status: BillStatus;
  cancelled_reason?: string;
  created_at: string;
}

export interface BillItem {
  id: UUID;
  product_id?: UUID;
  description: string;
  qty: number;
}

export type PaymentMode = "cash" | "upi" | "bank" | "cheque" | "other";

export interface PaymentAllocation {
  /** invoice_id for receipts, bill_id for vendor payments */
  target_id: UUID;
  amount: number;
}

/** A customer receipt (money in) or a vendor payment (money out). */
export interface Payment {
  id: UUID;
  business_id: UUID;
  direction: "in" | "out";
  /** customer_id when direction = in, vendor_id when direction = out */
  party_id: UUID;
  voucher_no: string;
  payment_date: string;
  amount: number;
  mode: PaymentMode;
  reference?: string;
  remarks?: string;
  allocations: PaymentAllocation[];
  created_at: string;
}

export interface ReminderSettings {
  days_before: number[]; // e.g. [7, 3]
  on_due_date: boolean;
  days_after: number[]; // e.g. [1, 7, 15]
  channel_in_app: boolean;
  channel_email: boolean;
  channel_push: boolean;
  channel_whatsapp: boolean;
}

export interface AuditEntry {
  id: UUID;
  business_id: UUID;
  at: string;
  user_name: string;
  action: string;
  entity: string;
  detail?: string;
}

export interface LedgerRow {
  date: string;
  particulars: string;
  ref: string;
  debit: number;
  credit: number;
  balance: number;
}

/* -------------------------------- inventory -------------------------------- */

export interface Product {
  id: UUID;
  business_id: UUID;
  name: string;
  sku?: string;
  hsn?: string;
  unit: string;
  sale_rate: number;
  purchase_rate: number;
  gst_rate: number;
  opening_stock: number;
  reorder_level: number;
  active: boolean;
  created_at: string;
}

/** A manual stock correction: positive adds stock, negative removes it. */
export interface StockAdjustment {
  id: UUID;
  business_id: UUID;
  product_id: UUID;
  adj_date: string;
  qty: number;
  reason?: string;
  created_at: string;
}
