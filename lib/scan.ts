"use client";

import type { Vendor } from "./types";
import { GST_RATES } from "./constants";

/** What the server accepts: a photo or PDF that fits in one request. */
export const SCAN_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Phone photos are often 5-10 MB. Shrinks them to something the server can
 * take and the reader can still read (long side 2200 px, JPEG). PDFs and
 * small images pass through untouched.
 */
export async function prepareScanFile(file: File): Promise<File> {
  const isImage = file.type.startsWith("image/");
  if (!isImage) {
    if (file.size > SCAN_MAX_BYTES) {
      throw new Error("That PDF is over 4 MB. Scan or photograph the bill instead, or enter it by hand.");
    }
    return file;
  }
  if (file.size <= 1.5 * 1024 * 1024 && /^image\/(jpeg|png)$/.test(file.type)) return file;

  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) {
    if (file.size > SCAN_MAX_BYTES) throw new Error("That image is too large. Take a smaller photo.");
    return file;
  }
  const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  for (const quality of [0.85, 0.7, 0.55]) {
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (blob && blob.size <= SCAN_MAX_BYTES) {
      return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
    }
  }
  throw new Error("That image is too large to read. Take a smaller photo.");
}

const norm = (s: string) => s.toLowerCase().replace(/\b(pvt|private|ltd|limited|llp|m\/s|messrs)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Finds the vendor a scanned bill belongs to: by GSTIN first, then by name. */
export function matchVendor(vendors: Vendor[], scanned: { name?: string; gstin?: string }): Vendor | undefined {
  const gstin = scanned.gstin?.replace(/\s+/g, "").toUpperCase();
  if (gstin && gstin.length >= 10) {
    const byGst = vendors.find((v) => v.gstin?.replace(/\s+/g, "").toUpperCase() === gstin);
    if (byGst) return byGst;
  }
  const name = norm(scanned.name ?? "");
  if (name.length < 3) return undefined;
  const exact = vendors.find((v) => norm(v.name) === name);
  if (exact) return exact;
  const loose = vendors.filter((v) => {
    const n = norm(v.name);
    return n.length >= 4 && (n.includes(name) || name.includes(n));
  });
  return loose.length === 1 ? loose[0] : undefined;
}

/** The GST slab closest to what the bill shows (it may print 17.99 or 9+9 as 18). */
export function snapGstRate(rate: number): number {
  return GST_RATES.reduce((best, r) => (Math.abs(r - rate) < Math.abs(best - rate) ? r : best), GST_RATES[0]!);
}
