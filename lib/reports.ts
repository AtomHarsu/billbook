// The twelve V1 reports, each built from the same in-memory book so the
// screen, the CSV and the print view can never disagree.

import type { Book } from "./selectors";
import {
  customerLedger,
  customerSummary,
  monthlySeries,
  openBills,
  openInvoices,
  vendorLedger,
  vendorSummary,
} from "./selectors";
import { billStatus, invoiceStatus, paidAgainst, r2 } from "./calc";
import { fmtDate, monthLabel } from "./format";

export type ReportId =
  | "sales-register"
  | "purchase-register"
  | "customer-outstanding"
  | "vendor-outstanding"
  | "customer-ledger"
  | "vendor-ledger"
  | "payments-received"
  | "payments-made"
  | "overdue-invoices"
  | "upcoming-payments"
  | "monthly-sales"
  | "monthly-purchases";

export interface ReportMeta {
  id: ReportId;
  name: string;
  description: string;
  group: "Sales" | "Purchases" | "Outstanding" | "Payments" | "Summary";
  needs?: "customer" | "vendor";
  dateFilter: boolean;
}

export const REPORTS: ReportMeta[] = [
  { id: "sales-register", name: "Sales Register", description: "Every invoice raised, with tax split and balance.", group: "Sales", dateFilter: true },
  { id: "monthly-sales", name: "Monthly Sales Summary", description: "Month-wise sales and collections.", group: "Summary", dateFilter: false },
  { id: "purchase-register", name: "Purchase Register", description: "Every vendor bill recorded, with GST and balance.", group: "Purchases", dateFilter: true },
  { id: "monthly-purchases", name: "Monthly Purchase Summary", description: "Month-wise purchases and payments made.", group: "Summary", dateFilter: false },
  { id: "customer-outstanding", name: "Customer Outstanding", description: "Receivables by customer, with ageing.", group: "Outstanding", dateFilter: false },
  { id: "vendor-outstanding", name: "Vendor Outstanding", description: "Payables by vendor, with ageing.", group: "Outstanding", dateFilter: false },
  { id: "overdue-invoices", name: "Overdue Invoice Report", description: "Invoices past their due date, oldest first.", group: "Outstanding", dateFilter: false },
  { id: "upcoming-payments", name: "Upcoming Payment Report", description: "Vendor bills falling due, earliest first.", group: "Outstanding", dateFilter: false },
  { id: "customer-ledger", name: "Customer Ledger", description: "Statement of account for one customer.", group: "Outstanding", needs: "customer", dateFilter: true },
  { id: "vendor-ledger", name: "Vendor Ledger", description: "Statement of account for one vendor.", group: "Outstanding", needs: "vendor", dateFilter: true },
  { id: "payments-received", name: "Payment Received Register", description: "All customer receipts with allocations.", group: "Payments", dateFilter: true },
  { id: "payments-made", name: "Payment Made Register", description: "All vendor payments with allocations.", group: "Payments", dateFilter: true },
];

export interface Column {
  key: string;
  label: string;
  align?: "right";
  money?: boolean;
  /** Pulled out of the row object for the on-screen link. */
  href?: (row: Row) => string | undefined;
}

export type Row = Record<string, string | number | undefined>;

export interface ReportResult {
  columns: Column[];
  rows: Row[];
  totals?: Row;
  note?: string;
}

export interface ReportFilters {
  from?: string;
  to?: string;
  partyId?: string;
  asOf: string;
}

export function buildReport(id: ReportId, book: Book, f: ReportFilters): ReportResult {
  const inRange = (date: string) => (!f.from || date >= f.from) && (!f.to || date <= f.to);

  switch (id) {
    case "sales-register": {
      const rows = book.invoices
        .filter((i) => inRange(i.invoice_date))
        .sort((a, b) => (a.invoice_date < b.invoice_date ? -1 : 1))
        .map((i) => {
          const paid = paidAgainst(i.id, book.payments);
          const st = invoiceStatus(i, book.payments, f.asOf);
          const live = i.status !== "draft" && st !== "cancelled";
          return {
            _id: i.id,
            date: fmtDate(i.invoice_date),
            no: i.invoice_no,
            customer: book.customers.find((c) => c.id === i.customer_id)?.name ?? "—",
            gstin: book.customers.find((c) => c.id === i.customer_id)?.gstin ?? "—",
            taxable: live ? i.taxable_amount : 0,
            cgst: live ? i.cgst : 0,
            sgst: live ? i.sgst : 0,
            igst: live ? i.igst : 0,
            total: live ? i.grand_total : 0,
            received: paid,
            balance: live ? r2(i.grand_total - paid) : 0,
            status: st,
          };
        });
      return {
        columns: [
          { key: "date", label: "Date" },
          { key: "no", label: "Invoice no.", href: (r) => `/invoices/${r._id}` },
          { key: "customer", label: "Customer" },
          { key: "gstin", label: "GSTIN" },
          { key: "taxable", label: "Taxable", align: "right", money: true },
          { key: "cgst", label: "CGST", align: "right", money: true },
          { key: "sgst", label: "SGST", align: "right", money: true },
          { key: "igst", label: "IGST", align: "right", money: true },
          { key: "total", label: "Total", align: "right", money: true },
          { key: "received", label: "Received", align: "right", money: true },
          { key: "balance", label: "Balance", align: "right", money: true },
          { key: "status", label: "Status" },
        ],
        rows,
        totals: totalsOf(rows, ["taxable", "cgst", "sgst", "igst", "total", "received", "balance"], "date", `${rows.length} invoices`),
        note: "Draft and cancelled invoices are listed but excluded from the totals.",
      };
    }

    case "purchase-register": {
      const rows = book.bills
        .filter((b) => inRange(b.bill_date))
        .sort((a, b) => (a.bill_date < b.bill_date ? -1 : 1))
        .map((b) => {
          const paid = paidAgainst(b.id, book.payments);
          const st = billStatus(b, book.payments, f.asOf);
          const live = st !== "cancelled";
          return {
            _id: b.id,
            date: fmtDate(b.bill_date),
            no: b.vendor_invoice_no,
            vendor: book.vendors.find((v) => v.id === b.vendor_id)?.name ?? "—",
            gstin: book.vendors.find((v) => v.id === b.vendor_id)?.gstin ?? "—",
            taxable: live ? b.taxable_amount : 0,
            gst: live ? b.gst_amount : 0,
            total: live ? b.total_amount : 0,
            paid,
            balance: live ? r2(b.total_amount - paid) : 0,
            status: st,
          };
        });
      return {
        columns: [
          { key: "date", label: "Date" },
          { key: "no", label: "Bill no.", href: (r) => `/bills/${r._id}` },
          { key: "vendor", label: "Vendor" },
          { key: "gstin", label: "GSTIN" },
          { key: "taxable", label: "Taxable", align: "right", money: true },
          { key: "gst", label: "GST", align: "right", money: true },
          { key: "total", label: "Total", align: "right", money: true },
          { key: "paid", label: "Paid", align: "right", money: true },
          { key: "balance", label: "Balance", align: "right", money: true },
          { key: "status", label: "Status" },
        ],
        rows,
        totals: totalsOf(rows, ["taxable", "gst", "total", "paid", "balance"], "date", `${rows.length} bills`),
      };
    }

    case "customer-outstanding": {
      const open = openInvoices(book, f.asOf);
      const rows = book.customers
        .map((c) => {
          const s = customerSummary(c, book, f.asOf);
          const mine = open.filter((r) => r.invoice.customer_id === c.id);
          const bucket = (b: string) => mine.filter((r) => r.bucket === b).reduce((t, r) => r2(t + r.balance), 0);
          return {
            _id: c.id,
            customer: c.name,
            mobile: c.mobile,
            terms: c.payment_terms_days === 0 ? "Immediate" : `${c.payment_terms_days} days`,
            current: bucket("current"),
            b1: bucket("1-30"),
            b2: bucket("31-60"),
            b3: bucket("61-90"),
            b4: bucket("90+"),
            outstanding: s.outstanding,
          };
        })
        .filter((r) => Number(r.outstanding) > 0.01)
        .sort((a, b) => Number(b.outstanding) - Number(a.outstanding));
      return {
        columns: [
          { key: "customer", label: "Customer", href: (r) => `/customers/${r._id}` },
          { key: "mobile", label: "Mobile" },
          { key: "terms", label: "Terms" },
          { key: "current", label: "Not due", align: "right", money: true },
          { key: "b1", label: "1–30 days", align: "right", money: true },
          { key: "b2", label: "31–60", align: "right", money: true },
          { key: "b3", label: "61–90", align: "right", money: true },
          { key: "b4", label: "90+", align: "right", money: true },
          { key: "outstanding", label: "Total due", align: "right", money: true },
        ],
        rows,
        totals: totalsOf(rows, ["current", "b1", "b2", "b3", "b4", "outstanding"], "customer", `${rows.length} customers`),
        note: "Ageing is counted from each invoice's due date. Opening balances are included in the total.",
      };
    }

    case "vendor-outstanding": {
      const open = openBills(book, f.asOf);
      const rows = book.vendors
        .map((v) => {
          const s = vendorSummary(v, book, f.asOf);
          const mine = open.filter((r) => r.bill.vendor_id === v.id);
          const bucket = (b: string) => mine.filter((r) => r.bucket === b).reduce((t, r) => r2(t + r.balance), 0);
          return {
            _id: v.id,
            vendor: v.name,
            mobile: v.mobile,
            terms: v.payment_terms_days === 0 ? "Immediate" : `${v.payment_terms_days} days`,
            current: bucket("current"),
            b1: bucket("1-30"),
            b2: bucket("31-60"),
            b3: bucket("61-90"),
            b4: bucket("90+"),
            outstanding: s.outstanding,
          };
        })
        .filter((r) => Number(r.outstanding) > 0.01)
        .sort((a, b) => Number(b.outstanding) - Number(a.outstanding));
      return {
        columns: [
          { key: "vendor", label: "Vendor", href: (r) => `/vendors/${r._id}` },
          { key: "mobile", label: "Mobile" },
          { key: "terms", label: "Terms" },
          { key: "current", label: "Not due", align: "right", money: true },
          { key: "b1", label: "1–30 days", align: "right", money: true },
          { key: "b2", label: "31–60", align: "right", money: true },
          { key: "b3", label: "61–90", align: "right", money: true },
          { key: "b4", label: "90+", align: "right", money: true },
          { key: "outstanding", label: "Total payable", align: "right", money: true },
        ],
        rows,
        totals: totalsOf(rows, ["current", "b1", "b2", "b3", "b4", "outstanding"], "vendor", `${rows.length} vendors`),
      };
    }

    case "customer-ledger": {
      const customer = book.customers.find((c) => c.id === f.partyId);
      if (!customer) return { columns: [], rows: [], note: "Select a customer to view the ledger." };
      const rows = customerLedger(customer, book)
        .filter((r) => !r.date || inRange(r.date))
        .map((r) => ({
          date: r.date ? fmtDate(r.date) : "Opening",
          particulars: r.particulars,
          ref: r.ref,
          debit: r.debit || undefined,
          credit: r.credit || undefined,
          balance: r.balance,
        }));
      return {
        columns: [
          { key: "date", label: "Date" },
          { key: "particulars", label: "Particulars" },
          { key: "ref", label: "Reference" },
          { key: "debit", label: "Debit", align: "right", money: true },
          { key: "credit", label: "Credit", align: "right", money: true },
          { key: "balance", label: "Balance", align: "right", money: true },
        ],
        rows,
        totals: {
          date: "Closing balance",
          debit: rows.reduce((s, r) => r2(s + (Number(r.debit) || 0)), 0),
          credit: rows.reduce((s, r) => r2(s + (Number(r.credit) || 0)), 0),
          balance: Number(rows[rows.length - 1]?.balance ?? 0),
        },
        note: `Statement of account for ${customer.name}.`,
      };
    }

    case "vendor-ledger": {
      const vendor = book.vendors.find((v) => v.id === f.partyId);
      if (!vendor) return { columns: [], rows: [], note: "Select a vendor to view the ledger." };
      const rows = vendorLedger(vendor, book)
        .filter((r) => !r.date || inRange(r.date))
        .map((r) => ({
          date: r.date ? fmtDate(r.date) : "Opening",
          particulars: r.particulars,
          ref: r.ref,
          debit: r.debit || undefined,
          credit: r.credit || undefined,
          balance: Math.abs(r.balance),
        }));
      return {
        columns: [
          { key: "date", label: "Date" },
          { key: "particulars", label: "Particulars" },
          { key: "ref", label: "Reference" },
          { key: "debit", label: "Paid", align: "right", money: true },
          { key: "credit", label: "Billed", align: "right", money: true },
          { key: "balance", label: "Balance", align: "right", money: true },
        ],
        rows,
        totals: {
          date: "Closing balance",
          debit: rows.reduce((s, r) => r2(s + (Number(r.debit) || 0)), 0),
          credit: rows.reduce((s, r) => r2(s + (Number(r.credit) || 0)), 0),
          balance: Number(rows[rows.length - 1]?.balance ?? 0),
        },
        note: `Statement of account for ${vendor.name}.`,
      };
    }

    case "payments-received":
    case "payments-made": {
      const dir = id === "payments-received" ? "in" : "out";
      const rows = book.payments
        .filter((p) => p.direction === dir && inRange(p.payment_date))
        .filter((p) => !f.partyId || p.party_id === f.partyId)
        .sort((a, b) => (a.payment_date < b.payment_date ? -1 : 1))
        .map((p) => {
          const allocated = p.allocations.reduce((s, a) => r2(s + a.amount), 0);
          return {
            _id: p.id,
            date: fmtDate(p.payment_date),
            no: p.voucher_no,
            party:
              dir === "in"
                ? book.customers.find((c) => c.id === p.party_id)?.name ?? "—"
                : book.vendors.find((v) => v.id === p.party_id)?.name ?? "—",
            mode: p.mode.toUpperCase(),
            ref: p.reference ?? "—",
            against:
              p.allocations
                .map((a) =>
                  dir === "in"
                    ? book.invoices.find((i) => i.id === a.target_id)?.invoice_no
                    : book.bills.find((b) => b.id === a.target_id)?.vendor_invoice_no
                )
                .filter(Boolean)
                .join(", ") || "On account",
            allocated,
            unallocated: r2(p.amount - allocated),
            amount: p.amount,
          };
        });
      return {
        columns: [
          { key: "date", label: "Date" },
          { key: "no", label: dir === "in" ? "Receipt no." : "Voucher no.", href: (r) => `/payments/${r._id}` },
          { key: "party", label: dir === "in" ? "Customer" : "Vendor" },
          { key: "mode", label: "Mode" },
          { key: "ref", label: "Reference" },
          { key: "against", label: "Against" },
          { key: "allocated", label: "Allocated", align: "right", money: true },
          { key: "unallocated", label: "On account", align: "right", money: true },
          { key: "amount", label: "Amount", align: "right", money: true },
        ],
        rows,
        totals: totalsOf(rows, ["allocated", "unallocated", "amount"], "date", `${rows.length} entries`),
      };
    }

    case "overdue-invoices": {
      const rows = openInvoices(book, f.asOf)
        .filter((r) => r.daysOverdue > 0)
        .filter((r) => !f.partyId || r.invoice.customer_id === f.partyId)
        .sort((a, b) => b.daysOverdue - a.daysOverdue)
        .map((r) => ({
          _id: r.invoice.id,
          no: r.invoice.invoice_no,
          customer: r.customerName,
          mobile: book.customers.find((c) => c.id === r.invoice.customer_id)?.mobile ?? "—",
          date: fmtDate(r.invoice.invoice_date),
          due: fmtDate(r.invoice.due_date),
          days: r.daysOverdue,
          bucket: r.bucket === "current" ? "Not due" : `${r.bucket} days`,
          total: r.invoice.grand_total,
          received: r.paid,
          balance: r.balance,
        }));
      return {
        columns: [
          { key: "no", label: "Invoice no.", href: (r) => `/invoices/${r._id}` },
          { key: "customer", label: "Customer" },
          { key: "mobile", label: "Mobile" },
          { key: "date", label: "Date" },
          { key: "due", label: "Due date" },
          { key: "days", label: "Days overdue", align: "right" },
          { key: "bucket", label: "Ageing" },
          { key: "total", label: "Total", align: "right", money: true },
          { key: "received", label: "Received", align: "right", money: true },
          { key: "balance", label: "Balance", align: "right", money: true },
        ],
        rows,
        totals: totalsOf(rows, ["total", "received", "balance"], "no", `${rows.length} invoices`),
      };
    }

    case "upcoming-payments": {
      const rows = openBills(book, f.asOf)
        .filter((r) => !f.partyId || r.bill.vendor_id === f.partyId)
        .sort((a, b) => (a.bill.due_date < b.bill.due_date ? -1 : 1))
        .map((r) => ({
          _id: r.bill.id,
          no: r.bill.vendor_invoice_no,
          vendor: r.vendorName,
          mobile: book.vendors.find((v) => v.id === r.bill.vendor_id)?.mobile ?? "—",
          date: fmtDate(r.bill.bill_date),
          due: fmtDate(r.bill.due_date),
          state: r.daysOverdue > 0 ? `${r.daysOverdue} days overdue` : "Upcoming",
          total: r.bill.total_amount,
          paid: r.paid,
          balance: r.balance,
        }));
      return {
        columns: [
          { key: "no", label: "Bill no.", href: (r) => `/bills/${r._id}` },
          { key: "vendor", label: "Vendor" },
          { key: "mobile", label: "Mobile" },
          { key: "date", label: "Bill date" },
          { key: "due", label: "Due date" },
          { key: "state", label: "Status" },
          { key: "total", label: "Total", align: "right", money: true },
          { key: "paid", label: "Paid", align: "right", money: true },
          { key: "balance", label: "Payable", align: "right", money: true },
        ],
        rows,
        totals: totalsOf(rows, ["total", "paid", "balance"], "no", `${rows.length} bills`),
      };
    }

    case "monthly-sales": {
      const rows = monthlySeries(book, 12).map((m) => ({
        month: monthLabel(m.key),
        invoices: book.invoices.filter(
          (i) => i.invoice_date.slice(0, 7) === m.key && i.status !== "draft" && i.status !== "cancelled"
        ).length,
        sales: m.sales,
        received: m.received,
        gap: r2(m.sales - m.received),
      }));
      return {
        columns: [
          { key: "month", label: "Month" },
          { key: "invoices", label: "Invoices", align: "right" },
          { key: "sales", label: "Sales", align: "right", money: true },
          { key: "received", label: "Collected", align: "right", money: true },
          { key: "gap", label: "Difference", align: "right", money: true },
        ],
        rows,
        totals: totalsOf(rows, ["invoices", "sales", "received", "gap"], "month", "12 months"),
        note: "Collections are counted in the month the payment was received, not the month of the invoice.",
      };
    }

    case "monthly-purchases": {
      const rows = monthlySeries(book, 12).map((m) => ({
        month: monthLabel(m.key),
        bills: book.bills.filter((b) => b.bill_date.slice(0, 7) === m.key && b.status !== "cancelled").length,
        purchases: m.purchases,
        paid: m.paid,
        gap: r2(m.purchases - m.paid),
      }));
      return {
        columns: [
          { key: "month", label: "Month" },
          { key: "bills", label: "Bills", align: "right" },
          { key: "purchases", label: "Purchases", align: "right", money: true },
          { key: "paid", label: "Paid", align: "right", money: true },
          { key: "gap", label: "Difference", align: "right", money: true },
        ],
        rows,
        totals: totalsOf(rows, ["bills", "purchases", "paid", "gap"], "month", "12 months"),
      };
    }
  }
}

function totalsOf(rows: Row[], keys: string[], labelKey: string, label: string): Row {
  const out: Row = { [labelKey]: label };
  for (const k of keys) {
    out[k] = rows.reduce((s, r) => r2(s + (Number(r[k]) || 0)), 0);
  }
  return out;
}
