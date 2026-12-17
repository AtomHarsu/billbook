import type { Business } from "./types";

/** The bank and UPI lines a business has filled in, ready to print. */
export function bankLines(b: Business): { label: string; value: string }[] {
  const rows: [string, string | null | undefined][] = [
    ["Account name", b.bank_account_holder],
    ["Bank", b.bank_name],
    ["Account no.", b.bank_account_no],
    ["IFSC", b.bank_ifsc],
    ["Branch", b.bank_branch],
    ["UPI ID", b.upi_id],
  ];
  return rows.filter(([, v]) => v && v.trim()).map(([label, v]) => ({ label, value: v!.trim() }));
}

export function hasPayInfo(b: Business): boolean {
  return bankLines(b).length > 0;
}

/** A upi://pay link; scanning it in any UPI app pre-fills payee, amount and note. */
export function upiLink(b: Business, amount: number, invoiceNo: string): string | null {
  const vpa = b.upi_id?.trim();
  if (!vpa) return null;
  const q = new URLSearchParams({ pa: vpa, pn: b.business_name, cu: "INR", tn: `Invoice ${invoiceNo}` });
  if (amount > 0.009) q.set("am", amount.toFixed(2));
  return `upi://pay?${q.toString().replace(/\+/g, "%20")}`;
}

/** The link as a QR code image (PNG data URL). Loaded on demand so it stays out of the main bundle. */
export async function upiQr(b: Business, amount: number, invoiceNo: string, size = 240): Promise<string | null> {
  const link = upiLink(b, amount, invoiceNo);
  if (!link) return null;
  const QR = await import("qrcode");
  return QR.toDataURL(link, { margin: 1, width: size, color: { dark: "#012751", light: "#FFFFFF" } });
}
