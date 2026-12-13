"use client";

/**
 * Client-side exports.
 *
 * - CSV opens in Excel / Google Sheets (what "Excel export" means in V1).
 * - PDF uses the browser print dialog against a print stylesheet, so an
 *   invoice prints and saves identically. When the Node backend lands,
 *   swap `printPage()` for a server-rendered PDF endpoint.
 */

export type Cell = string | number | null | undefined;

export function downloadCSV(filename: string, headers: string[], rows: Cell[][]) {
  const esc = (v: Cell) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = [headers, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  const blob = new Blob(["﻿" + body], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printPage() {
  window.print();
}

/** Saves a Blob (such as a PDF) to the device. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export type ShareOutcome = "shared" | "cancelled" | "unsupported";

/**
 * Hands the PDF file itself to the phone's share sheet, so WhatsApp, Gmail and
 * the rest receive a real attachment. Where the browser can't share files
 * (most desktop browsers), the result is "unsupported" and the caller falls back.
 */
export async function sharePdfFile(blob: Blob, filename: string, title: string, text?: string): Promise<ShareOutcome> {
  const file = new File([blob], filename, { type: "application/pdf" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (typeof nav.share !== "function" || typeof nav.canShare !== "function" || !nav.canShare({ files: [file] })) {
    return "unsupported";
  }
  try {
    await nav.share({ files: [file], title, text });
    return "shared";
  } catch (e) {
    if ((e as { name?: string }).name === "AbortError") return "cancelled";
    return "unsupported";
  }
}

/** Opens WhatsApp with a pre-filled message. Works on mobile and desktop web. */
export function shareOnWhatsApp(mobile: string, message: string) {
  const digits = (mobile || "").replace(/\D/g, "");
  const phone = digits.length === 10 ? `91${digits}` : digits;
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  window.open(url, "_blank", "noopener");
}

export function shareByEmail(email: string, subject: string, body: string) {
  window.location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
