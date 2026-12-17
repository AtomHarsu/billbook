"use client";

/**
 * Builds a real PDF file of an invoice (text and vector, not a screenshot), so
 * it can be downloaded, or attached to WhatsApp / email through the phone's
 * share sheet. jsPDF is loaded on demand, so it never weighs down the rest of
 * the app.
 */

import { bankLines, upiQr } from "./payInfo";
import type { Business, Customer, Invoice } from "./types";
import { itemAmounts, invoiceTotals } from "./calc";
import { amountInWords, fmtDate, num } from "./format";

const INK: [number, number, number] = [12, 34, 64];
const SOFT: [number, number, number] = [59, 80, 110];
const FAINT: [number, number, number] = [130, 146, 170];
const RULE: [number, number, number] = [217, 225, 238];
const BRAND: [number, number, number] = [1, 47, 100];
const RED: [number, number, number] = [184, 66, 46];

/** The standard PDF fonts have no rupee sign, so amounts are written "Rs." */
const rs = (n: number) => `Rs. ${num(n)}`;

interface LoadedImage {
  dataUrl: string;
  format: "PNG" | "JPEG";
  width: number;
  height: number;
}

async function loadImage(url?: string | null): Promise<LoadedImage | undefined> {
  if (!url) return undefined;
  try {
    const res = await fetch(url, { mode: "cors", cache: "force-cache" });
    if (!res.ok) return undefined;
    const blob = await res.blob();
    const dataUrl: string = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
    const dims: { width: number; height: number } = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error("bad image"));
      img.src = dataUrl;
    });
    const format = /jpe?g/i.test(blob.type) ? "JPEG" : "PNG";
    return { dataUrl, format, ...dims };
  } catch {
    // A logo that can't be fetched must never stop the invoice from being made.
    return undefined;
  }
}

/** Fit an image inside a box, keeping its proportions. */
function fit(img: LoadedImage, maxW: number, maxH: number) {
  const scale = Math.min(maxW / img.width, maxH / img.height);
  return { w: img.width * scale, h: img.height * scale };
}

export interface InvoicePdfInput {
  business: Business;
  invoice: Invoice;
  customer?: Customer;
  /** Total received so far, to print the balance. */
  paid: number;
  cancelled?: boolean;
}

export interface InvoicePdf {
  blob: Blob;
  filename: string;
}

export function invoiceFilename(business: Business, invoice: Invoice) {
  const clean = (s: string) => s.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${clean(invoice.invoice_no)}-${clean(business.business_name).slice(0, 30)}.pdf`;
}

export async function buildInvoicePdf({ business, invoice, customer, paid, cancelled }: InvoicePdfInput): Promise<InvoicePdf> {
  const [{ jsPDF }, autoTableModule, logo, signature] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    loadImage(business.logo_url),
    loadImage(business.signature_url),
  ]);
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const right = W - M;
  const totals = invoiceTotals(invoice.items, invoice.is_igst);

  const color = (c: [number, number, number]) => doc.setTextColor(c[0], c[1], c[2]);
  const line = (y: number, c = RULE, w = 0.6, x1 = M, x2 = right) => {
    doc.setDrawColor(c[0], c[1], c[2]);
    doc.setLineWidth(w);
    doc.line(x1, y, x2, y);
  };
  const wrap = (text: string, width: number) => doc.splitTextToSize(text, width) as string[];

  /* ------------------------------- masthead ------------------------------- */
  let y = M;
  let leftBottom = y;
  if (logo) {
    const { w, h } = fit(logo, 120, 48);
    doc.addImage(logo.dataUrl, logo.format, M, y, w, h);
    leftBottom = y + h + 8;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  color(INK);
  const nameLines = wrap(business.business_name, 290);
  doc.text(nameLines, M, leftBottom + 12);
  leftBottom += 12 + (nameLines.length - 1) * 17;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  color(SOFT);
  const info: string[] = [];
  if (business.address) info.push(...wrap(business.address, 270));
  info.push([business.mobile, business.email].filter(Boolean).join("  |  "));
  if (business.gstin) info.push(`GSTIN ${business.gstin}${business.pan ? `   PAN ${business.pan}` : ""}`);
  info.push(`${business.state}, ${business.country}`);
  doc.text(info, M, leftBottom + 14, { lineHeightFactor: 1.35 });
  leftBottom += 14 + info.length * 11.5;

  // right block
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  color(BRAND);
  doc.text("TAX INVOICE", right, M + 10, { align: "right" });
  doc.setFontSize(18);
  color(INK);
  doc.text(invoice.invoice_no, right, M + 32, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  color(SOFT);
  doc.text(`Dated ${fmtDate(invoice.invoice_date)}`, right, M + 48, { align: "right" });
  doc.text(`Payable by ${fmtDate(invoice.due_date)}`, right, M + 60, { align: "right" });
  if (cancelled) {
    doc.setFont("helvetica", "bold");
    color(RED);
    doc.text("CANCELLED", right, M + 76, { align: "right" });
  }

  y = Math.max(leftBottom, M + 84) + 8;
  line(y, INK, 1);

  /* ------------------------------- parties ------------------------------- */
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  color(FAINT);
  doc.text("BILLED TO", M, y);
  doc.text("PLACE OF SUPPLY", W / 2 + 20, y);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  color(INK);
  const billName = wrap(customer?.name ?? "-", W / 2 - M - 20);
  doc.text(billName, M, y + 15);
  let by = y + 15 + (billName.length - 1) * 13;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  color(SOFT);
  const billInfo: string[] = [];
  if (customer?.contact_person) billInfo.push(customer.contact_person);
  if (customer?.billing_address) billInfo.push(...wrap(customer.billing_address, W / 2 - M - 20));
  if (customer?.mobile) billInfo.push(customer.mobile);
  if (customer?.gstin) billInfo.push(`GSTIN ${customer.gstin}`);
  doc.text(billInfo, M, by + 14, { lineHeightFactor: 1.35 });
  by += 14 + billInfo.length * 11.5;

  doc.setFontSize(9);
  color(INK);
  doc.text(customer?.state ?? "-", W / 2 + 20, y + 14);
  color(SOFT);
  doc.setFontSize(8.5);
  doc.text(invoice.is_igst ? "IGST (inter-state supply)" : "CGST and SGST (within state)", W / 2 + 20, y + 27);
  doc.text(
    customer
      ? `Payment terms: ${customer.payment_terms_days === 0 ? "immediate" : `${customer.payment_terms_days} days`}`
      : "",
    W / 2 + 20,
    y + 40
  );

  y = Math.max(by, y + 52) + 8;
  line(y);

  /* -------------------------------- lines -------------------------------- */
  autoTable(doc, {
    startY: y + 6,
    margin: { left: M, right: M },
    theme: "plain",
    head: [["#", "Description", "HSN", "Qty", "Rate", "Disc.", "Taxable", "GST", "Amount"]],
    body: invoice.items.map((it, i) => {
      const a = itemAmounts(it);
      return [
        String(i + 1),
        it.description,
        it.hsn || "-",
        it.qty.toLocaleString("en-IN", { maximumFractionDigits: 3 }),
        num(it.rate),
        it.discount_pct ? `${it.discount_pct}%` : "-",
        num(a.taxable),
        `${num(a.tax)}\n@ ${it.gst_rate}%`,
        num(a.total),
      ];
    }),
    styles: { font: "helvetica", fontSize: 8.5, textColor: INK, cellPadding: { top: 6, bottom: 6, left: 4, right: 4 }, lineColor: RULE, lineWidth: 0 },
    headStyles: { textColor: FAINT, fontStyle: "normal", fontSize: 7.5, lineWidth: { bottom: 0.6 } as never, lineColor: RULE },
    bodyStyles: { valign: "top" },
    didDrawCell: (data) => {
      if (data.section === "body") {
        doc.setDrawColor(233, 230, 220);
        doc.setLineWidth(0.5);
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
      }
    },
    columnStyles: {
      0: { cellWidth: 18, textColor: FAINT },
      1: { cellWidth: "auto" },
      2: { cellWidth: 38, textColor: SOFT },
      3: { halign: "right", cellWidth: 50 },
      4: { halign: "right", cellWidth: 54 },
      5: { halign: "right", cellWidth: 32, textColor: SOFT },
      6: { halign: "right", cellWidth: 60 },
      7: { halign: "right", cellWidth: 62, textColor: SOFT },
      8: { halign: "right", cellWidth: 64, fontStyle: "bold" },
    },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY ?? y + 40) + 18;

  /* ------------------------------- totals ------------------------------- */
  const need = 150 + totals.by_rate.length * 11;
  if (y + need > H - M) {
    doc.addPage();
    y = M;
  }

  const boxW = 190;
  const boxX = right - boxW;
  let ty = y;
  const row = (label: string, value: string, opts: { bold?: boolean; c?: [number, number, number] } = {}) => {
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(opts.bold ? 10 : 9);
    color(opts.c ?? (opts.bold ? INK : SOFT));
    doc.text(label, boxX, ty);
    doc.text(value, right, ty, { align: "right" });
    ty += opts.bold ? 18 : 14;
  };
  row("Taxable amount", rs(invoice.taxable_amount));
  if (invoice.is_igst) row("IGST", rs(invoice.igst));
  else {
    row("CGST", rs(invoice.cgst));
    row("SGST", rs(invoice.sgst));
  }
  row("Round off", `${invoice.round_off < 0 ? "-" : ""}${rs(Math.abs(invoice.round_off))}`);
  line(ty - 8, INK, 0.8, boxX, right);
  ty += 6;
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  color(INK);
  doc.text("Grand total", boxX, ty);
  doc.text(rs(invoice.grand_total), right, ty, { align: "right" });
  ty += 20;
  if (paid > 0 && !cancelled && invoice.status !== "draft") {
    const balance = Math.max(invoice.grand_total - paid, 0);
    row("Received", rs(paid), { c: [45, 125, 98] });
    row("Balance due", rs(balance), { bold: true, c: balance > 0.01 ? RED : INK });
  }

  // tax summary + words (left)
  let ly = y;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  color(FAINT);
  doc.text("TAX SUMMARY", M, ly);
  ly += 12;
  doc.setFontSize(8.5);
  color(SOFT);
  doc.text("Rate", M, ly);
  doc.text("Taxable", M + 90, ly, { align: "right" });
  doc.text("Tax", M + 150, ly, { align: "right" });
  ly += 4;
  line(ly, RULE, 0.5, M, M + 150);
  ly += 11;
  for (const s of totals.by_rate) {
    color(SOFT);
    doc.text(`${s.rate}%`, M, ly);
    color(INK);
    doc.text(num(s.taxable), M + 90, ly, { align: "right" });
    doc.text(num(s.tax), M + 150, ly, { align: "right" });
    ly += 11;
  }
  ly += 10;
  doc.setFontSize(7.5);
  color(FAINT);
  doc.text("AMOUNT IN WORDS", M, ly);
  ly += 12;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  color(INK);
  const words = wrap(amountInWords(invoice.grand_total), 250);
  doc.text(words, M, ly);
  ly += words.length * 12;

  y = Math.max(ty, ly) + 14;

  /* ----------------------- terms, notes and signature ----------------------- */
  const sigBlock = 96;
  const termsLines = invoice.terms ? wrap(invoice.terms, 280) : [];
  const notesLines = invoice.notes ? wrap(invoice.notes, 280) : [];
  const payRows = bankLines(business).flatMap((l) => wrap(`${l.label}: ${l.value}`, 190));
  const qrUrl = payRows.length
    ? await upiQr(business, Math.max(0, invoice.grand_total - paid), invoice.invoice_no, 220)
    : null;
  const payH = payRows.length ? 18 + payRows.length * 11 : 0;
  const termsH = (termsLines.length + notesLines.length) * 11 + (termsLines.length ? 16 : 0) + 8 + payH;
  if (y + Math.max(termsH, sigBlock, qrUrl ? 90 : 0) > H - M) {
    doc.addPage();
    y = M;
  }
  line(y);
  y += 16;

  let cy = y;
  if (termsLines.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    color(FAINT);
    doc.text("TERMS", M, cy);
    cy += 12;
    doc.setFontSize(8.5);
    color(SOFT);
    doc.text(termsLines, M, cy, { lineHeightFactor: 1.3 });
    cy += termsLines.length * 11 + 6;
  }
  if (notesLines.length) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    color(SOFT);
    doc.text(notesLines, M, cy, { lineHeightFactor: 1.3 });
    cy += notesLines.length * 11 + 6;
  }
  if (payRows.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    color(FAINT);
    doc.text("PAY TO", M, cy + 6);
    doc.setFontSize(8.5);
    color(SOFT);
    doc.text(payRows, M, cy + 18, { lineHeightFactor: 1.3 });
    if (qrUrl) {
      const qx = M + 205;
      doc.addImage(qrUrl, "PNG", qx, y - 2, 70, 70);
      doc.setFontSize(7);
      color(FAINT);
      doc.text("Scan to pay", qx + 35, y + 76, { align: "center" });
    }
  }

  // signature, right aligned
  const sigW = 170;
  const sigX = right - sigW;
  if (signature) {
    const { w, h } = fit(signature, 130, 46);
    doc.addImage(signature.dataUrl, signature.format, sigX + (sigW - w) / 2, y - 2, w, h);
  }
  const sigLineY = y + 54;
  line(sigLineY, [192, 204, 223], 0.7, sigX, right);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  color(INK);
  doc.text(`For ${business.business_name}`, sigX + sigW / 2, sigLineY + 12, { align: "center", maxWidth: sigW });
  doc.setFontSize(7.5);
  color(FAINT);
  doc.text("Authorised signatory", sigX + sigW / 2, sigLineY + 24, { align: "center" });

  // page footer on every page
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    color(FAINT);
    doc.text(`${business.business_name}  |  ${invoice.invoice_no}`, M, H - 20);
    doc.text(`Page ${p} of ${pages}`, right, H - 20, { align: "right" });
  }

  return { blob: doc.output("blob"), filename: invoiceFilename(business, invoice) };
}
