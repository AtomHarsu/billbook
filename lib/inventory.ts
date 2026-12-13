// Stock on hand is worked out from the records, never stored:
//
//   opening stock
//   + stock received on purchase bills        (bill lines linked to a product)
//   + manual adjustments (positive or negative)
//   - quantity sold on invoices               (sent, part-paid, paid or overdue;
//                                              drafts and cancelled invoices do not count)
//
// Editing or cancelling an invoice or bill therefore always keeps stock right.

import type { Bill, Invoice, Product, StockAdjustment } from "./types";
import { r2 } from "./calc";

export interface StockBook {
  products: Product[];
  invoices: Invoice[];
  bills: Bill[];
  stockAdjustments: StockAdjustment[];
}

export interface StockLevel {
  product: Product;
  opening: number;
  purchased: number;
  adjusted: number;
  sold: number;
  onHand: number;
  /** onHand x purchase rate */
  value: number;
  low: boolean;
  out: boolean;
}

const q3 = (n: number) => Math.round(n * 1000) / 1000;

const counts = (inv: Invoice) => inv.status !== "draft" && inv.status !== "cancelled";

export function stockLevels(book: StockBook): StockLevel[] {
  const sold = new Map<string, number>();
  for (const inv of book.invoices) {
    if (!counts(inv)) continue;
    for (const it of inv.items) {
      if (it.product_id) sold.set(it.product_id, q3((sold.get(it.product_id) ?? 0) + it.qty));
    }
  }
  const bought = new Map<string, number>();
  for (const bill of book.bills) {
    if (bill.status === "cancelled") continue;
    for (const it of bill.items ?? []) {
      if (it.product_id) bought.set(it.product_id, q3((bought.get(it.product_id) ?? 0) + it.qty));
    }
  }
  const adjusted = new Map<string, number>();
  for (const a of book.stockAdjustments) {
    adjusted.set(a.product_id, q3((adjusted.get(a.product_id) ?? 0) + a.qty));
  }

  return book.products.map((product) => {
    const s = sold.get(product.id) ?? 0;
    const p = bought.get(product.id) ?? 0;
    const a = adjusted.get(product.id) ?? 0;
    const onHand = q3(product.opening_stock + p + a - s);
    return {
      product,
      opening: product.opening_stock,
      purchased: p,
      adjusted: a,
      sold: s,
      onHand,
      value: r2(Math.max(onHand, 0) * product.purchase_rate),
      low: product.reorder_level > 0 && onHand <= product.reorder_level && onHand > 0,
      out: onHand <= 0,
    };
  });
}

export type MovementKind = "opening" | "purchase" | "sale" | "adjustment";

export interface Movement {
  key: string;
  date: string;
  kind: MovementKind;
  /** invoice / bill number, or the adjustment reason */
  ref: string;
  /** where to open the source document, when there is one */
  href?: string;
  /** signed: + adds stock, - removes it */
  qty: number;
  balance: number;
}

/** Every stock movement for one product, oldest first, with a running balance. */
export function movementsFor(productId: string, book: StockBook): Movement[] {
  const product = book.products.find((p) => p.id === productId);
  if (!product) return [];
  const rows: Omit<Movement, "balance">[] = [];

  if (product.opening_stock) {
    rows.push({
      key: "opening",
      date: product.created_at.slice(0, 10),
      kind: "opening",
      ref: "Opening stock",
      qty: product.opening_stock,
    });
  }
  for (const bill of book.bills) {
    if (bill.status === "cancelled") continue;
    for (const it of bill.items ?? []) {
      if (it.product_id === productId && it.qty) {
        rows.push({
          key: `bill-${bill.id}-${it.id}`,
          date: bill.bill_date,
          kind: "purchase",
          ref: `Bill ${bill.vendor_invoice_no}`,
          href: `/bills/${bill.id}`,
          qty: it.qty,
        });
      }
    }
  }
  for (const inv of book.invoices) {
    if (!counts(inv)) continue;
    for (const it of inv.items) {
      if (it.product_id === productId && it.qty) {
        rows.push({
          key: `inv-${inv.id}-${it.id}`,
          date: inv.invoice_date,
          kind: "sale",
          ref: `Invoice ${inv.invoice_no}`,
          href: `/invoices/${inv.id}`,
          qty: -it.qty,
        });
      }
    }
  }
  for (const a of book.stockAdjustments) {
    if (a.product_id === productId) {
      rows.push({
        key: `adj-${a.id}`,
        date: a.adj_date,
        kind: "adjustment",
        ref: a.reason?.trim() || "Stock adjustment",
        qty: a.qty,
      });
    }
  }

  rows.sort((a, b) => (a.date === b.date ? (a.kind === "sale" ? 1 : -1) : a.date < b.date ? -1 : 1));
  let balance = 0;
  return rows.map((r) => {
    balance = q3(balance + r.qty);
    return { ...r, balance };
  });
}

/** Best guess at which product a scanned or typed line refers to. */
export function matchProduct(
  products: Product[],
  line: { description: string; hsn?: string }
): Product | undefined {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const text = norm(line.description);
  if (!text) return undefined;
  const active = products.filter((p) => p.active);
  const exact = active.find((p) => norm(p.name) === text || (p.sku && norm(p.sku) === text));
  if (exact) return exact;
  const contained = active.filter((p) => {
    const n = norm(p.name);
    return n.length >= 3 && (text.includes(n) || n.includes(text));
  });
  if (contained.length === 1) return contained[0];
  if (contained.length > 1 && line.hsn) {
    const byHsn = contained.filter((p) => p.hsn && p.hsn === line.hsn);
    if (byHsn.length === 1) return byHsn[0];
  }
  return undefined;
}

export function fmtQty(n: number): string {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 3 });
}
