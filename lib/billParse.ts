/**
 * Turns the plain text an OCR engine read off a vendor's bill into the fields
 * the purchase-bill form needs. Pure functions, no browser APIs, so it can be
 * tested on its own.
 *
 * OCR gives text, not meaning. Everything here is a best guess from the
 * labels printed on Indian GST invoices; the person always checks the result.
 */
import { GST_RATES } from "./constants";
import type { Vendor } from "./types";

export interface ParsedBill {
  vendor_name?: string;
  vendor_gstin?: string;
  invoice_number?: string;
  /** yyyy-mm-dd */
  invoice_date?: string;
  /** yyyy-mm-dd */
  due_date?: string;
  taxable_amount?: number;
  gst_rate?: number;
  total_amount?: number;
}

const GSTIN_RE = /(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])/;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const round2 = (n: number) => Math.round(n * 100) / 100;

function cleanLines(text: string): string[] {
  return text
    .replace(/[   ]/g, " ")
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Every amount on a line, in order. Handles 1,23,456.78 and "Rs." / "₹" prefixes. */
function amountsIn(line: string): number[] {
  const out: number[] = [];
  const re = /(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const n = Number(m[1].replace(/,/g, ""));
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

/** The amount that goes with a label: on the same line, else on the next one. */
function amountAfterLabel(lines: string[], i: number, labelEnd: number): number | undefined {
  const tail = lines[i].slice(labelEnd);
  // Drop percentages so "GST 18% 1,800.00" gives 1,800 and not 18.
  const sameLine = amountsIn(tail.replace(/\d+(?:\.\d+)?\s*%/g, " "));
  if (sameLine.length) return sameLine[sameLine.length - 1];
  const next = lines[i + 1];
  if (next) {
    const n = amountsIn(next.replace(/\d+(?:\.\d+)?\s*%/g, " "));
    if (n.length) return n[n.length - 1];
  }
  return undefined;
}

export function parseDate(raw: string): string | undefined {
  const iso = (y: number, m: number, d: number) => {
    if (y < 100) y += 2000;
    if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  let m = raw.match(/\b(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})\b/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = raw.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = raw.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s\-]*([A-Za-z]{3,9})[\s,.\-]*(\d{2,4})\b/);
  if (m) {
    const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (mi >= 0) return iso(+m[3], mi + 1, +m[1]);
  }
  return undefined;
}

function findGstins(lines: string[]): string[] {
  const found: string[] = [];
  for (const line of lines) {
    const m = line.toUpperCase().replace(/\s+/g, "").match(GSTIN_RE);
    if (m && !found.includes(m[1])) found.push(m[1]);
  }
  return found;
}

function findInvoiceNumber(lines: string[]): string | undefined {
  const label = /(?:tax\s*)?(?:invoice|inv|bill)\s*(?:(?:no|number|num)\b|#)\.?\s*[:\-#.]?\s*/i;
  const valid = (v: string | undefined) => (v && /\d/.test(v) && !/^date$/i.test(v) ? v.replace(/[.,;:]+$/, "") : undefined);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(label);
    if (!m) continue;
    const rest = lines[i].slice((m.index ?? 0) + m[0].length);
    const token = rest.match(/^([A-Za-z0-9][A-Za-z0-9\/\-_.]{0,24})/)?.[1];
    const v = valid(token) ?? valid(lines[i + 1]?.match(/^([A-Za-z0-9][A-Za-z0-9\/\-_.]{0,24})/)?.[1]);
    if (v) return v;
  }
  return undefined;
}

function findDate(lines: string[], labelRe: RegExp, skipRe?: RegExp): string | undefined {
  for (let i = 0; i < lines.length; i++) {
    if (skipRe && skipRe.test(lines[i])) continue;
    const m = lines[i].match(labelRe);
    if (!m) continue;
    const d = parseDate(lines[i].slice((m.index ?? 0) + m[0].length)) ?? parseDate(lines[i + 1] ?? "");
    if (d) return d;
  }
  return undefined;
}

function findGstRate(lines: string[]): number | undefined {
  const all = lines.join("\n");
  const rates = (kind: string) => {
    const re = new RegExp(`${kind}\\s*(?:@|at|rate)?\\s*[:\\-]?\\s*(\\d{1,2}(?:\\.\\d+)?)\\s*%`, "gi");
    const out: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(all))) out.push(Number(m[1]));
    return out;
  };
  const igst = rates("igst");
  if (igst.length) return Math.max(...igst);
  const cgst = rates("cgst");
  const sgst = [...rates("sgst"), ...rates("utgst")];
  if (cgst.length && sgst.length) return Math.max(...cgst) + Math.max(...sgst);
  if (cgst.length) return Math.max(...cgst) * 2;
  const plain = rates("gst");
  if (plain.length) return Math.max(...plain);
  // Last resort: any standard slab printed with a % sign.
  const slabs = [...all.matchAll(/(\d{1,2}(?:\.\d+)?)\s*%/g)].map((m) => Number(m[1])).filter((n) => [5, 12, 18, 28].includes(n));
  return slabs.length ? Math.max(...slabs) : undefined;
}

const NOT_A_NAME =
  /^(tax\s*invoice|invoice|bill|original|duplicate|triplicate|cash\s*memo|credit\s*memo|gstin|gst\s*no|pan|ph|phone|mob|mobile|tel|email|e-?mail|date|page|e-?way|original for|invoice no|bill no|state|place of supply|bill to|ship to|buyer|customer|to:|due|dated?)\b/i;
const COMPANY_WORD =
  /\b(pvt|private|ltd|limited|llp|traders?|enterprises?|industries|agency|agencies|stores?|mart|corporation|corp|sons|bros|brothers|company|co\.|distributors?|suppliers?|associates|marketing|textiles?|electricals?|hardware|foods?|pharma|trading)\b/i;

function findVendorName(lines: string[], vendorGstin?: string): string | undefined {
  const top = lines.slice(0, 14);
  const ok = (l: string) =>
    /[A-Za-z]{3,}/.test(l) && !NOT_A_NAME.test(l) && !/@/.test(l) && !/\d{6,}/.test(l.replace(/\s/g, "")) && l.length <= 70;
  const withSuffix = top.find((l) => ok(l) && COMPANY_WORD.test(l));
  let name = withSuffix ?? top.find(ok);
  if (!name && vendorGstin) {
    const i = lines.findIndex((l) => l.toUpperCase().replace(/\s+/g, "").includes(vendorGstin));
    if (i > 0) name = lines.slice(Math.max(0, i - 4), i).reverse().find(ok);
  }
  return name?.replace(/^m\/s\.?\s*/i, "").replace(/[|•*_]+/g, " ").replace(/\s+/g, " ").trim() || undefined;
}

export function snapGstRate(rate: number): number {
  return GST_RATES.reduce((best, r) => (Math.abs(r - rate) < Math.abs(best - rate) ? r : best), GST_RATES[0]);
}

export function parseBillText(text: string, opts: { ownGstin?: string } = {}): ParsedBill {
  const lines = cleanLines(text);
  const out: ParsedBill = {};
  if (!lines.length) return out;

  // Vendor GSTIN: the first one printed that is not the buyer's own.
  const own = (opts.ownGstin ?? "").toUpperCase();
  const gstins = findGstins(lines).filter((g) => g !== own);
  if (gstins.length) out.vendor_gstin = gstins[0];

  out.vendor_name = findVendorName(lines, out.vendor_gstin);
  out.invoice_number = findInvoiceNumber(lines);

  out.invoice_date =
    findDate(lines, /(?:invoice|inv|bill)\s*date\b\.?\s*[:\-]?\s*/i) ??
    findDate(lines, /\bdated?\b\.?\s*[:\-]?\s*/i, /due|supply|delivery|order|po\b/i) ??
    lines.map((l) => (/due/i.test(l) ? undefined : parseDate(l))).find(Boolean);
  out.due_date = findDate(lines, /\bdue\s*date\b\.?\s*[:\-]?\s*/i);

  const rate = findGstRate(lines);
  if (rate !== undefined) out.gst_rate = snapGstRate(rate);

  // Taxable amount: the last "taxable value / sub total" figure on the bill.
  const taxableLabel = /taxable\s*(?:value|amount|amt)|total\s*(?:before|excl\w*)\s*(?:gst|tax)|amount\s*before\s*(?:gst|tax)|sub\s*-?\s*total|net\s*amount/i;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(taxableLabel);
    if (!m) continue;
    const v = amountAfterLabel(lines, i, (m.index ?? 0) + m[0].length);
    if (v && v > 0) out.taxable_amount = v;
  }

  // Grand total: used to work out the taxable amount when it isn't printed.
  const totalLabel = /(?:grand\s*total|total\s*amount\s*payable|amount\s*payable|net\s*payable|invoice\s*(?:total|value)|total\s*invoice\s*value|total\s*amount|bill\s*amount)/i;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(totalLabel);
    if (!m) continue;
    const v = amountAfterLabel(lines, i, (m.index ?? 0) + m[0].length);
    if (v && v > 0) out.total_amount = v;
  }
  if (out.taxable_amount === undefined && out.total_amount !== undefined) {
    out.taxable_amount = round2(out.total_amount / (1 + (out.gst_rate ?? 0) / 100));
  }
  return out;
}

const NAME_NOISE = /\b(pvt|private|ltd|limited|llp|m\/s|ms)\b/g;
const normName = (s: string) =>
  s
    .toLowerCase()
    .replace(NAME_NOISE, " ")
    .replace(/[^a-z0-9]/g, "");

/** Finds the vendor already in the person's list: by GSTIN first, then by name. */
export function matchVendor(vendors: Vendor[], found: { name?: string; gstin?: string }): Vendor | undefined {
  if (found.gstin) {
    const g = found.gstin.toUpperCase();
    const byGstin = vendors.find((v) => v.gstin?.toUpperCase() === g);
    if (byGstin) return byGstin;
  }
  if (found.name) {
    const n = normName(found.name);
    if (n.length >= 4) {
      return vendors.find((v) => {
        const vn = normName(v.name);
        return vn.length >= 4 && (vn === n || vn.includes(n) || n.includes(vn));
      });
    }
  }
  return undefined;
}
