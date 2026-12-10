// Indian number / currency / date formatting helpers.

export function inr(n: number, opts: { decimals?: boolean } = {}): string {
  const decimals = opts.decimals ?? true;
  const v = Number.isFinite(n) ? n : 0;
  return (
    "₹" +
    v.toLocaleString("en-IN", {
      minimumFractionDigits: decimals ? 2 : 0,
      maximumFractionDigits: decimals ? 2 : 0,
    })
  );
}

/** Compact Indian form for dashboard tiles: ₹1.25 L, ₹3.4 Cr */
export function inrShort(n: number): string {
  const v = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (v >= 1e7) return `${sign}₹${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `${sign}₹${(v / 1e5).toFixed(2)} L`;
  if (v >= 1e3) return `${sign}₹${(v / 1e3).toFixed(1)} K`;
  return `${sign}₹${v.toFixed(0)}`;
}

export function num(n: number, dp = 2): string {
  return (Number.isFinite(n) ? n : 0).toLocaleString("en-IN", {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  });
}

export function today(): string {
  return toISO(new Date());
}

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  return toISO(d);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  const d1 = new Date(a + "T00:00:00").getTime();
  const d2 = new Date(b + "T00:00:00").getTime();
  return Math.round((d2 - d1) / 86400000);
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function fmtDate(iso?: string): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}

export function fmtDateShort(iso?: string): string {
  if (!iso) return "—";
  const [, m, d] = iso.split("-");
  if (!m || !d) return iso;
  return `${d} ${MONTHS[Number(m) - 1]}`;
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function monthLabel(key: string): string {
  const [y, m] = key.split("-");
  return `${MONTHS[Number(m) - 1]} ${y.slice(2)}`;
}

export function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${fmtDate(toISO(d))}, ${d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/** Amount in words, Indian system — used on printed invoices. */
export function amountInWords(amount: number): string {
  const n = Math.floor(Math.abs(amount));
  const paise = Math.round((Math.abs(amount) - n) * 100);
  if (n === 0 && paise === 0) return "Zero Rupees Only";
  const words = [crore(n), paise ? `and ${two(paise)} Paise` : ""]
    .filter(Boolean)
    .join(" ");
  return `${words} Only`.replace(/\s+/g, " ").trim();

  function crore(v: number): string {
    const parts: string[] = [];
    const cr = Math.floor(v / 1e7);
    const lakh = Math.floor((v % 1e7) / 1e5);
    const th = Math.floor((v % 1e5) / 1000);
    const hun = Math.floor((v % 1000) / 100);
    const rest = v % 100;
    if (cr) parts.push(`${two(cr)} Crore`);
    if (lakh) parts.push(`${two(lakh)} Lakh`);
    if (th) parts.push(`${two(th)} Thousand`);
    if (hun) parts.push(`${two(hun)} Hundred`);
    if (rest) parts.push(two(rest));
    return parts.join(" ") + " Rupees";
  }
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = [
  "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty",
  "Ninety",
];

function two(v: number): string {
  if (v < 20) return ONES[v]!;
  const t = Math.floor(v / 10);
  const o = v % 10;
  return TENS[t]! + (o ? ` ${ONES[o]}` : "");
}
