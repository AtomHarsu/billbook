// Derived views over the store. Pure functions so they can be reused
// by the mobile app or moved into Postgres views later.

import type {
  Bill,
  Customer,
  Invoice,
  LedgerRow,
  Payment,
  ReminderSettings,
  Vendor,
} from "./types";
import {
  ageBucket,
  billBalance,
  billStatus,
  invoiceBalance,
  invoiceStatus,
  paidAgainst,
  partyUnallocated,
  r2,
  unallocatedAmount,
} from "./calc";
import { daysBetween, monthKey, today } from "./format";

export interface Book {
  customers: Customer[];
  vendors: Vendor[];
  invoices: Invoice[];
  bills: Bill[];
  payments: Payment[];
}

const LIVE_INVOICE = (i: Invoice) => i.status !== "draft" && i.status !== "cancelled";
const LIVE_BILL = (b: Bill) => b.status !== "cancelled";

/* ----------------------------- dashboard ----------------------------- */

export interface DashboardStats {
  totalSales: number;
  totalPurchases: number;
  receivables: number;
  payables: number;
  overdueReceivables: number;
  overduePayables: number;
  paymentsReceived: number;
  paymentsMade: number;
  invoiceCount: number;
  billCount: number;
  overdueInvoiceCount: number;
  overdueBillCount: number;
  advancesFromCustomers: number;
}

export function dashboardStats(book: Book, asOf = today()): DashboardStats {
  const live = book.invoices.filter(LIVE_INVOICE);
  const liveBills = book.bills.filter(LIVE_BILL);

  const receivableRows = live.map((i) => ({
    inv: i,
    bal: invoiceBalance(i, book.payments),
    overdue: invoiceStatus(i, book.payments, asOf) === "overdue",
  }));
  const payableRows = liveBills.map((b) => ({
    bill: b,
    bal: billBalance(b, book.payments),
    overdue: billStatus(b, book.payments, asOf) === "overdue",
  }));

  const openingReceivable = book.customers.reduce((s, c) => r2(s + c.opening_balance), 0);
  const openingPayable = book.vendors.reduce((s, v) => r2(s + v.opening_balance), 0);

  return {
    totalSales: live.reduce((s, i) => r2(s + i.grand_total), 0),
    totalPurchases: liveBills.reduce((s, b) => r2(s + b.total_amount), 0),
    receivables: r2(receivableRows.reduce((s, r) => r2(s + r.bal), 0) + openingReceivable),
    payables: r2(payableRows.reduce((s, r) => r2(s + r.bal), 0) + openingPayable),
    overdueReceivables: receivableRows.filter((r) => r.overdue).reduce((s, r) => r2(s + r.bal), 0),
    overduePayables: payableRows.filter((r) => r.overdue).reduce((s, r) => r2(s + r.bal), 0),
    paymentsReceived: book.payments.filter((p) => p.direction === "in").reduce((s, p) => r2(s + p.amount), 0),
    paymentsMade: book.payments.filter((p) => p.direction === "out").reduce((s, p) => r2(s + p.amount), 0),
    invoiceCount: live.length,
    billCount: liveBills.length,
    overdueInvoiceCount: receivableRows.filter((r) => r.overdue && r.bal > 0).length,
    overdueBillCount: payableRows.filter((r) => r.overdue && r.bal > 0).length,
    advancesFromCustomers: book.payments
      .filter((p) => p.direction === "in")
      .reduce((s, p) => r2(s + unallocatedAmount(p)), 0),
  };
}

export interface MonthlyPoint {
  key: string;
  sales: number;
  purchases: number;
  received: number;
  paid: number;
}

export function monthlySeries(book: Book, months = 6): MonthlyPoint[] {
  const keys: string[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = months - 1; i >= 0; i--) {
    const t = new Date(d.getFullYear(), d.getMonth() - i, 1);
    keys.push(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}`);
  }
  return keys.map((key) => ({
    key,
    sales: book.invoices
      .filter((i) => LIVE_INVOICE(i) && monthKey(i.invoice_date) === key)
      .reduce((s, i) => r2(s + i.grand_total), 0),
    purchases: book.bills
      .filter((b) => LIVE_BILL(b) && monthKey(b.bill_date) === key)
      .reduce((s, b) => r2(s + b.total_amount), 0),
    received: book.payments
      .filter((p) => p.direction === "in" && monthKey(p.payment_date) === key)
      .reduce((s, p) => r2(s + p.amount), 0),
    paid: book.payments
      .filter((p) => p.direction === "out" && monthKey(p.payment_date) === key)
      .reduce((s, p) => r2(s + p.amount), 0),
  }));
}

/* ------------------------- party-level summaries ------------------------- */

export interface PartySummary {
  invoiced: number;
  settled: number;
  outstanding: number;
  overdue: number;
  openDocs: number;
  advance: number;
  lastActivity?: string;
}

export function customerSummary(
  customer: Customer,
  book: Book,
  asOf = today()
): PartySummary {
  const rows = book.invoices.filter((i) => i.customer_id === customer.id && LIVE_INVOICE(i));
  const invoiced = rows.reduce((s, i) => r2(s + i.grand_total), 0);
  const received = book.payments
    .filter((p) => p.direction === "in" && p.party_id === customer.id)
    .reduce((s, p) => r2(s + p.amount), 0);
  const open = rows.filter((i) => invoiceBalance(i, book.payments) > 0.01);
  const overdue = open
    .filter((i) => invoiceStatus(i, book.payments, asOf) === "overdue")
    .reduce((s, i) => r2(s + invoiceBalance(i, book.payments)), 0);
  const dates = [
    ...rows.map((i) => i.invoice_date),
    ...book.payments.filter((p) => p.party_id === customer.id).map((p) => p.payment_date),
  ].sort();
  return {
    invoiced,
    settled: received,
    outstanding: r2(
      open.reduce((s, i) => r2(s + invoiceBalance(i, book.payments)), 0) + customer.opening_balance
    ),
    overdue,
    openDocs: open.length,
    advance: partyUnallocated(customer.id, book.payments.filter((p) => p.direction === "in")),
    lastActivity: dates[dates.length - 1],
  };
}

export function vendorSummary(vendor: Vendor, book: Book, asOf = today()): PartySummary {
  const rows = book.bills.filter((b) => b.vendor_id === vendor.id && LIVE_BILL(b));
  const billed = rows.reduce((s, b) => r2(s + b.total_amount), 0);
  const paid = book.payments
    .filter((p) => p.direction === "out" && p.party_id === vendor.id)
    .reduce((s, p) => r2(s + p.amount), 0);
  const open = rows.filter((b) => billBalance(b, book.payments) > 0.01);
  const overdue = open
    .filter((b) => billStatus(b, book.payments, asOf) === "overdue")
    .reduce((s, b) => r2(s + billBalance(b, book.payments)), 0);
  const dates = [
    ...rows.map((b) => b.bill_date),
    ...book.payments.filter((p) => p.party_id === vendor.id).map((p) => p.payment_date),
  ].sort();
  return {
    invoiced: billed,
    settled: paid,
    outstanding: r2(
      open.reduce((s, b) => r2(s + billBalance(b, book.payments)), 0) + vendor.opening_balance
    ),
    overdue,
    openDocs: open.length,
    advance: partyUnallocated(vendor.id, book.payments.filter((p) => p.direction === "out")),
    lastActivity: dates[dates.length - 1],
  };
}

/* ------------------------------- ledgers ------------------------------- */

export function customerLedger(customer: Customer, book: Book): LedgerRow[] {
  const rows: Omit<LedgerRow, "balance">[] = [];
  if (customer.opening_balance) {
    rows.push({
      date: "",
      particulars: "Opening balance",
      ref: "—",
      debit: customer.opening_balance,
      credit: 0,
    });
  }
  for (const i of book.invoices.filter((x) => x.customer_id === customer.id && LIVE_INVOICE(x))) {
    rows.push({
      date: i.invoice_date,
      particulars: "Sales invoice",
      ref: i.invoice_no,
      debit: i.grand_total,
      credit: 0,
    });
  }
  for (const p of book.payments.filter((x) => x.direction === "in" && x.party_id === customer.id)) {
    rows.push({
      date: p.payment_date,
      particulars: `Payment received (${p.mode.toUpperCase()})`,
      ref: p.voucher_no,
      debit: 0,
      credit: p.amount,
    });
  }
  return runningBalance(rows);
}

export function vendorLedger(vendor: Vendor, book: Book): LedgerRow[] {
  const rows: Omit<LedgerRow, "balance">[] = [];
  if (vendor.opening_balance) {
    rows.push({
      date: "",
      particulars: "Opening balance",
      ref: "—",
      debit: 0,
      credit: vendor.opening_balance,
    });
  }
  for (const b of book.bills.filter((x) => x.vendor_id === vendor.id && LIVE_BILL(x))) {
    rows.push({
      date: b.bill_date,
      particulars: "Purchase bill",
      ref: b.vendor_invoice_no,
      debit: 0,
      credit: b.total_amount,
    });
  }
  for (const p of book.payments.filter((x) => x.direction === "out" && x.party_id === vendor.id)) {
    rows.push({
      date: p.payment_date,
      particulars: `Payment made (${p.mode.toUpperCase()})`,
      ref: p.voucher_no,
      debit: p.amount,
      credit: 0,
    });
  }
  return runningBalance(rows);
}

function runningBalance(rows: Omit<LedgerRow, "balance">[]): LedgerRow[] {
  const sorted = [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let bal = 0;
  return sorted.map((r) => {
    bal = r2(bal + r.debit - r.credit);
    return { ...r, balance: bal };
  });
}

/* ------------------------------ reminders ------------------------------ */

export type ReminderKind = "before" | "due" | "after";

export interface ReminderItem {
  key: string;
  kind: ReminderKind;
  side: "receivable" | "payable";
  partyId: string;
  partyName: string;
  partyMobile: string;
  partyEmail?: string;
  docId: string;
  docNo: string;
  dueDate: string;
  daysOut: number; // negative = still to come, 0 = today, positive = overdue by n days
  balance: number;
  remindersEnabled: boolean;
}

export function dueReminders(
  book: Book,
  settings: ReminderSettings,
  asOf = today()
): ReminderItem[] {
  const out: ReminderItem[] = [];

  const matches = (daysOut: number): ReminderKind | null => {
    if (daysOut === 0 && settings.on_due_date) return "due";
    if (daysOut < 0 && settings.days_before.includes(-daysOut)) return "before";
    if (daysOut > 0 && settings.days_after.includes(daysOut)) return "after";
    if (daysOut > 0 && settings.days_after.length > 0 && daysOut > Math.max(...settings.days_after))
      return "after";
    return null;
  };

  for (const inv of book.invoices.filter(LIVE_INVOICE)) {
    const bal = invoiceBalance(inv, book.payments);
    if (bal <= 0.01) continue;
    const daysOut = daysBetween(inv.due_date, asOf);
    const kind = matches(daysOut);
    if (!kind) continue;
    const c = book.customers.find((x) => x.id === inv.customer_id);
    out.push({
      key: `r-${inv.id}-${kind}-${daysOut}`,
      kind,
      side: "receivable",
      partyId: inv.customer_id,
      partyName: c?.name ?? "Unknown customer",
      partyMobile: c?.mobile ?? "",
      partyEmail: c?.email,
      docId: inv.id,
      docNo: inv.invoice_no,
      dueDate: inv.due_date,
      daysOut,
      balance: bal,
      remindersEnabled: c?.reminders_enabled ?? true,
    });
  }

  for (const bill of book.bills.filter(LIVE_BILL)) {
    const bal = billBalance(bill, book.payments);
    if (bal <= 0.01) continue;
    const daysOut = daysBetween(bill.due_date, asOf);
    const kind = matches(daysOut);
    if (!kind) continue;
    const v = book.vendors.find((x) => x.id === bill.vendor_id);
    out.push({
      key: `p-${bill.id}-${kind}-${daysOut}`,
      kind,
      side: "payable",
      partyId: bill.vendor_id,
      partyName: v?.name ?? "Unknown vendor",
      partyMobile: v?.mobile ?? "",
      partyEmail: v?.email,
      docId: bill.id,
      docNo: bill.vendor_invoice_no,
      dueDate: bill.due_date,
      daysOut,
      balance: bal,
      remindersEnabled: v?.reminders_enabled ?? true,
    });
  }

  return out.sort((a, b) => b.daysOut - a.daysOut);
}

/* -------------------------- open-document lists -------------------------- */

export interface OpenInvoice {
  invoice: Invoice;
  customerName: string;
  paid: number;
  balance: number;
  status: ReturnType<typeof invoiceStatus>;
  bucket: ReturnType<typeof ageBucket>;
  daysOverdue: number;
}

export function openInvoices(book: Book, asOf = today()): OpenInvoice[] {
  return book.invoices
    .filter(LIVE_INVOICE)
    .map((invoice) => ({
      invoice,
      customerName: book.customers.find((c) => c.id === invoice.customer_id)?.name ?? "—",
      paid: paidAgainst(invoice.id, book.payments),
      balance: invoiceBalance(invoice, book.payments),
      status: invoiceStatus(invoice, book.payments, asOf),
      bucket: ageBucket(invoice.due_date, asOf),
      daysOverdue: Math.max(0, daysBetween(invoice.due_date, asOf)),
    }))
    .filter((r) => r.balance > 0.01)
    .sort((a, b) => (a.invoice.due_date < b.invoice.due_date ? -1 : 1));
}

export interface OpenBill {
  bill: Bill;
  vendorName: string;
  paid: number;
  balance: number;
  status: ReturnType<typeof billStatus>;
  bucket: ReturnType<typeof ageBucket>;
  daysOverdue: number;
}

export function openBills(book: Book, asOf = today()): OpenBill[] {
  return book.bills
    .filter(LIVE_BILL)
    .map((bill) => ({
      bill,
      vendorName: book.vendors.find((v) => v.id === bill.vendor_id)?.name ?? "—",
      paid: paidAgainst(bill.id, book.payments),
      balance: billBalance(bill, book.payments),
      status: billStatus(bill, book.payments, asOf),
      bucket: ageBucket(bill.due_date, asOf),
      daysOverdue: Math.max(0, daysBetween(bill.due_date, asOf)),
    }))
    .filter((r) => r.balance > 0.01)
    .sort((a, b) => (a.bill.due_date < b.bill.due_date ? -1 : 1));
}
