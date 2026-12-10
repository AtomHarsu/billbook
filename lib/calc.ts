// All money maths lives here so the website and (later) the mobile app
// can share one source of truth. Every amount is rounded to 2 decimals
// at each step to avoid floating point drift in totals.

import type {
  Bill,
  BillStatus,
  Invoice,
  InvoiceItem,
  InvoiceStatus,
  Payment,
} from "./types";
import { daysBetween, today } from "./format";

export function r2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export interface ItemAmounts {
  gross: number;
  discount: number;
  taxable: number;
  tax: number;
  total: number;
}

export function itemAmounts(item: InvoiceItem): ItemAmounts {
  const gross = r2((item.qty || 0) * (item.rate || 0));
  const discount = r2((gross * (item.discount_pct || 0)) / 100);
  const taxable = r2(gross - discount);
  const tax = r2((taxable * (item.gst_rate || 0)) / 100);
  return { gross, discount, taxable, tax, total: r2(taxable + tax) };
}

export interface InvoiceTotals {
  taxable_amount: number;
  cgst: number;
  sgst: number;
  igst: number;
  total_tax: number;
  round_off: number;
  grand_total: number;
  /** taxable + tax per GST slab, for the invoice print tax summary */
  by_rate: { rate: number; taxable: number; tax: number }[];
}

export function invoiceTotals(
  items: InvoiceItem[],
  isIgst: boolean
): InvoiceTotals {
  let taxable = 0;
  let tax = 0;
  const slabs = new Map<number, { taxable: number; tax: number }>();

  for (const it of items) {
    const a = itemAmounts(it);
    taxable = r2(taxable + a.taxable);
    tax = r2(tax + a.tax);
    const slab = slabs.get(it.gst_rate) ?? { taxable: 0, tax: 0 };
    slab.taxable = r2(slab.taxable + a.taxable);
    slab.tax = r2(slab.tax + a.tax);
    slabs.set(it.gst_rate, slab);
  }

  const igst = isIgst ? tax : 0;
  const cgst = isIgst ? 0 : r2(tax / 2);
  const sgst = isIgst ? 0 : r2(tax - cgst);
  const beforeRound = r2(taxable + tax);
  const grand = Math.round(beforeRound);
  const round_off = r2(grand - beforeRound);

  return {
    taxable_amount: taxable,
    cgst,
    sgst,
    igst,
    total_tax: tax,
    round_off,
    grand_total: grand,
    by_rate: [...slabs.entries()]
      .map(([rate, v]) => ({ rate, ...v }))
      .sort((a, b) => a.rate - b.rate),
  };
}

export function billTotals(taxable: number, gstRate: number) {
  const gst_amount = r2((taxable * gstRate) / 100);
  return { gst_amount, total_amount: r2(taxable + gst_amount) };
}

/** Total allocated to one invoice/bill across all payments. */
export function paidAgainst(id: string, payments: Payment[]): number {
  let sum = 0;
  for (const p of payments) {
    for (const a of p.allocations) {
      if (a.target_id === id) sum = r2(sum + a.amount);
    }
  }
  return sum;
}

export function invoiceBalance(inv: Invoice, payments: Payment[]): number {
  if (inv.status === "cancelled" || inv.status === "draft") return 0;
  return r2(inv.grand_total - paidAgainst(inv.id, payments));
}

export function billBalance(bill: Bill, payments: Payment[]): number {
  if (bill.status === "cancelled") return 0;
  return r2(bill.total_amount - paidAgainst(bill.id, payments));
}

/**
 * Status is derived from payments and the due date, never stored stale.
 * Draft and cancelled are manual states and always win.
 */
export function invoiceStatus(
  inv: Invoice,
  payments: Payment[],
  asOf = today()
): InvoiceStatus {
  if (inv.status === "draft" || inv.status === "cancelled") return inv.status;
  const paid = paidAgainst(inv.id, payments);
  if (paid >= inv.grand_total - 0.01) return "paid";
  const overdue = daysBetween(inv.due_date, asOf) > 0;
  if (paid > 0) return overdue ? "overdue" : "partially_paid";
  return overdue ? "overdue" : "sent";
}

export function billStatus(
  bill: Bill,
  payments: Payment[],
  asOf = today()
): BillStatus {
  if (bill.status === "cancelled") return "cancelled";
  const paid = paidAgainst(bill.id, payments);
  if (paid >= bill.total_amount - 0.01) return "paid";
  const overdue = daysBetween(bill.due_date, asOf) > 0;
  if (paid > 0) return overdue ? "overdue" : "partially_paid";
  return overdue ? "overdue" : "unpaid";
}

/** Money received but not yet tied to any invoice (advance). */
export function unallocatedAmount(p: Payment): number {
  const allocated = p.allocations.reduce((s, a) => r2(s + a.amount), 0);
  return r2(p.amount - allocated);
}

export function partyUnallocated(partyId: string, payments: Payment[]): number {
  return payments
    .filter((p) => p.party_id === partyId)
    .reduce((s, p) => r2(s + unallocatedAmount(p)), 0);
}

export type AgeBucket = "current" | "1-30" | "31-60" | "61-90" | "90+";

export function ageBucket(dueDate: string, asOf = today()): AgeBucket {
  const d = daysBetween(dueDate, asOf);
  if (d <= 0) return "current";
  if (d <= 30) return "1-30";
  if (d <= 60) return "31-60";
  if (d <= 90) return "61-90";
  return "90+";
}

export const AGE_BUCKETS: AgeBucket[] = ["current", "1-30", "31-60", "61-90", "90+"];

export function sum<T>(rows: T[], pick: (row: T) => number): number {
  return rows.reduce((s, row) => r2(s + pick(row)), 0);
}
