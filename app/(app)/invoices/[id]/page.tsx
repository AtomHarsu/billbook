"use client";

import { useMemo, useState } from "react";
import PayTo from "@/components/PayTo";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import DeleteRecord from "@/components/DeleteRecord";
import { invoiceStatus, invoiceTotals, itemAmounts, paidAgainst } from "@/lib/calc";
import { amountInWords, fmtDate, fmtDateTime, inr, num } from "@/lib/format";
import { downloadBlob, printPage, shareByEmail, shareOnWhatsApp, sharePdfFile } from "@/lib/export";
import { buildInvoicePdf } from "@/lib/invoicePdf";
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Money,
  Pill,
  StatusBadge,
  Table,
  TableWrap,
  Td,
  Th,
  useToast,
} from "@/components/ui";
import { IconArrowLeft, IconCheck, IconDownload, IconEdit, IconPrint, IconShare, IconWallet, IconWhatsApp } from "@/components/icons";

export default function InvoiceDetailPage() {
  const params = useParams<{ id: string }>();
  const store = useStore();
  const { business } = store;
  const { toast, toastNode } = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [pdfBusy, setPdfBusy] = useState<null | "download" | "share" | "whatsapp">(null);

  const invoice = store.invoices.find((i) => i.id === params.id);
  const customer = store.customers.find((c) => c.id === invoice?.customer_id);

  const paid = useMemo(() => (invoice ? paidAgainst(invoice.id, store.payments) : 0), [invoice, store.payments]);
  const status = useMemo(
    () => (invoice ? invoiceStatus(invoice, store.payments) : "draft"),
    [invoice, store.payments]
  );
  const receipts = useMemo(
    () =>
      invoice
        ? store.payments
            .filter((p) => p.allocations.some((a) => a.target_id === invoice.id))
            .sort((a, b) => (a.payment_date < b.payment_date ? 1 : -1))
        : [],
    [invoice, store.payments]
  );
  const totals = useMemo(() => (invoice ? invoiceTotals(invoice.items, invoice.is_igst) : null), [invoice]);

  if (!invoice || !totals) {
    return (
      <Card>
        <EmptyState
          title="Invoice not found"
          action={
            <Link href="/invoices" className="btn btn-primary">
              Back to invoices
            </Link>
          }
        />
      </Card>
    );
  }

  const balance = status === "cancelled" || invoice.status === "draft" ? 0 : invoice.grand_total - paid;
  const shareText =
    `Dear ${customer?.contact_person || customer?.name || "Customer"},\n\n` +
    `Invoice ${invoice.invoice_no} dated ${fmtDate(invoice.invoice_date)} for ${inr(invoice.grand_total)} ` +
    `is due on ${fmtDate(invoice.due_date)}.\n` +
    (balance > 0.01 && paid > 0 ? `Balance payable: ${inr(balance)}\n` : "") +
    `\n${business.business_name}\n${business.mobile}`;

  /** The invoice as a real PDF file. */
  async function makePdf() {
    return buildInvoicePdf({ business, invoice: invoice!, customer, paid, cancelled: status === "cancelled" });
  }

  async function downloadPdf() {
    setPdfBusy("download");
    try {
      const pdf = await makePdf();
      downloadBlob(pdf.blob, pdf.filename);
      toast("PDF downloaded");
    } catch {
      toast("The PDF couldn't be created. Try again.");
    }
    setPdfBusy(null);
  }

  /** Share sheet with the PDF attached; on desktop the file is downloaded instead. */
  async function sharePdf() {
    setPdfBusy("share");
    try {
      const pdf = await makePdf();
      const outcome = await sharePdfFile(pdf.blob, pdf.filename, `Invoice ${invoice!.invoice_no}`, shareText);
      if (outcome === "unsupported") {
        downloadBlob(pdf.blob, pdf.filename);
        toast("PDF downloaded. Attach it to your message to share it.");
      }
    } catch {
      toast("The PDF couldn't be created. Try again.");
    }
    setPdfBusy(null);
  }

  /**
   * WhatsApp can't be handed a file by a web link, so: on a phone the share
   * sheet attaches the real PDF; on a computer the PDF is saved and the chat
   * opens with the message, ready for the file to be dropped in.
   */
  async function whatsappPdf() {
    if (!customer?.mobile) return;
    setPdfBusy("whatsapp");
    try {
      const pdf = await makePdf();
      const outcome = await sharePdfFile(pdf.blob, pdf.filename, `Invoice ${invoice!.invoice_no}`, shareText);
      if (outcome === "unsupported") {
        downloadBlob(pdf.blob, pdf.filename);
        shareOnWhatsApp(customer.mobile, shareText);
        toast("PDF saved. Attach it in the WhatsApp chat that just opened.");
      }
    } catch {
      toast("The PDF couldn't be created. Try again.");
    }
    setPdfBusy(null);
  }

  return (
    <>
      {/* ----------------------------- action bar ----------------------------- */}
      <div className="no-print mb-6">
        <Link
          href="/invoices"
          className="inline-flex items-center gap-1 text-[0.8125rem] text-ink-muted hover:text-bottle-700 mb-2.5"
        >
          <IconArrowLeft className="w-3.5 h-3.5" />
          Invoices
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-baseline gap-3 flex-wrap">
            <h1 className="display text-[1.75rem] sm:text-[2rem] leading-none text-ink">{invoice.invoice_no}</h1>
            <StatusBadge status={status} />
            <span className="text-xs text-ink-faint">{invoice.is_igst ? "IGST" : "CGST + SGST"}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {customer?.mobile && (
              <button className="btn btn-secondary btn-sm" disabled={pdfBusy !== null} onClick={whatsappPdf}>
                <IconWhatsApp className="w-4 h-4" />
                {pdfBusy === "whatsapp" ? "Preparing…" : "WhatsApp"}
              </button>
            )}
            <button className="btn btn-secondary btn-sm" disabled={pdfBusy !== null} onClick={sharePdf}>
              <IconShare className="w-4 h-4" />
              {pdfBusy === "share" ? "Preparing…" : "Share PDF"}
            </button>
            <button className="btn btn-secondary btn-sm" disabled={pdfBusy !== null} onClick={downloadPdf}>
              <IconDownload className="w-4 h-4" />
              {pdfBusy === "download" ? "Preparing…" : "Download PDF"}
            </button>
            {customer?.email && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  shareByEmail(customer.email!, `Invoice ${invoice.invoice_no} — ${business.business_name}`, shareText)
                }
              >
                Email
              </button>
            )}
            <button className="btn btn-secondary btn-sm" onClick={printPage}>
              <IconPrint className="w-4 h-4" />
              Print
            </button>
            {invoice.status === "draft" && store.allows("invoice.edit") && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  store.markInvoiceSent(invoice.id);
                  toast("Invoice marked as sent");
                }}
              >
                <IconCheck className="w-4 h-4" />
                Mark as sent
              </button>
            )}
            {status !== "cancelled" && store.allows("invoice.edit") && (
              <Link href={`/invoices/${invoice.id}/edit`} className="btn btn-secondary btn-sm">
                <IconEdit className="w-4 h-4" />
                Edit
              </Link>
            )}
            {balance > 0.01 && store.allows("payment.record") && (
              <Link
                href={`/payments/new?direction=in&party=${invoice.customer_id}&invoice=${invoice.id}`}
                className="btn btn-primary btn-sm"
              >
                <IconWallet className="w-4 h-4" />
                Record payment
              </Link>
            )}
          </div>
        </div>

        {/* where this invoice stands */}
        <div className="strip grid grid-cols-2 sm:grid-cols-4 mt-5">
          <Strip label="Invoice total" value={inr(invoice.grand_total)} />
          <Strip label="Received" value={inr(paid)} tone={paid > 0 ? "good" : "muted"} />
          <Strip label="Balance due" value={inr(balance)} tone={balance > 0.01 ? "bad" : "muted"} />
          <Strip label="Due date" value={fmtDate(invoice.due_date)} />
        </div>

        {status === "cancelled" && (
          <p className="mt-4 text-sm text-ink-soft border-l-2 border-rule-strong pl-3">
            Cancelled{invoice.cancelled_reason ? `: ${invoice.cancelled_reason}` : "."} The record stays in the book
            for your audit trail.
          </p>
        )}
        {invoice.status === "draft" && (
          <p className="mt-4 text-sm text-signal-ochre border-l-2 border-signal-ochre/40 pl-3">
            A draft. It stays out of your sales and receivables until you mark it as sent.
          </p>
        )}
      </div>

      {/* --------------------------- the document --------------------------- */}
      <article className="sheet print-plain overflow-hidden">
        <div className="p-6 sm:p-10">
          {/* masthead */}
          <header className="flex flex-col sm:flex-row sm:justify-between gap-5 pb-6 border-b border-ink">
            <div className="min-w-0">
              {business.logo_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={business.logo_url} alt="" className="h-12 w-auto max-w-[9rem] object-contain mb-3" />
              )}
              <h2 className="font-serif text-xl sm:text-2xl text-ink leading-tight">{business.business_name}</h2>
              {business.address && (
                <p className="text-xs text-ink-soft mt-2 max-w-[18rem] leading-relaxed">{business.address}</p>
              )}
              <div className="text-xs text-ink-soft mt-2 space-y-0.5 leading-relaxed">
                <p>
                  {business.mobile}
                  {business.email ? ` · ${business.email}` : ""}
                </p>
                {business.gstin && (
                  <p>
                    GSTIN <span className="text-ink">{business.gstin}</span>
                    {business.pan ? ` · PAN ${business.pan}` : ""}
                  </p>
                )}
                <p>
                  {business.state}, {business.country}
                </p>
              </div>
            </div>
            <div className="sm:text-right shrink-0">
              <p className="font-serif text-lg sm:text-xl text-ink">Tax invoice</p>
              <p className="display text-2xl text-ink mt-1">{invoice.invoice_no}</p>
              <div className="text-xs text-ink-soft mt-2 space-y-0.5">
                <p>Dated {fmtDate(invoice.invoice_date)}</p>
                <p>Payable by {fmtDate(invoice.due_date)}</p>
              </div>
              {status === "cancelled" && (
                <p className="mt-3 inline-block border border-signal-red/50 text-signal-red text-2xs px-2 py-0.5 rounded">
                  Cancelled
                </p>
              )}
            </div>
          </header>

          {/* parties */}
          <div className="grid sm:grid-cols-2 gap-6 py-6 border-b border-rule">
            <div>
              <p className="text-2xs text-ink-faint">Billed to</p>
              <p className="font-serif text-base text-ink mt-1.5">{customer?.name ?? "—"}</p>
              {customer?.contact_person && <p className="text-xs text-ink-soft mt-0.5">{customer.contact_person}</p>}
              {customer?.billing_address && (
                <p className="text-xs text-ink-soft mt-1 max-w-[18rem] leading-relaxed">{customer.billing_address}</p>
              )}
              <div className="text-xs text-ink-soft mt-1 space-y-0.5">
                {customer?.mobile && <p>{customer.mobile}</p>}
                {customer?.gstin && (
                  <p>
                    GSTIN <span className="text-ink">{customer.gstin}</span>
                  </p>
                )}
              </div>
            </div>
            <dl className="sm:text-right text-xs text-ink-soft space-y-1.5">
              <div>
                <dt className="inline text-ink-faint">Place of supply </dt>
                <dd className="inline text-ink">{customer?.state ?? "—"}</dd>
              </div>
              <div>
                <dt className="inline text-ink-faint">Tax </dt>
                <dd className="inline text-ink">
                  {invoice.is_igst ? "IGST, inter-state" : "CGST and SGST, within state"}
                </dd>
              </div>
              <div>
                <dt className="inline text-ink-faint">Terms </dt>
                <dd className="inline text-ink">
                  {customer
                    ? customer.payment_terms_days === 0
                      ? "Immediate"
                      : `${customer.payment_terms_days} days`
                    : "—"}
                </dd>
              </div>
            </dl>
          </div>

          {/* lines */}
          <div className="py-2 -mx-6 sm:mx-0 px-6 sm:px-0 overflow-x-auto">
            <table className="min-w-[640px] sm:min-w-full text-sm">
              <thead>
                <tr className="border-b border-rule">
                  <th className="py-3 pr-3 text-left text-2xs font-medium text-ink-faint w-7">#</th>
                  <th className="py-3 pr-3 text-left text-2xs font-medium text-ink-faint">Description</th>
                  <th className="py-3 px-3 text-left text-2xs font-medium text-ink-faint whitespace-nowrap">HSN</th>
                  <th className="py-3 px-3 text-right text-2xs font-medium text-ink-faint">Qty</th>
                  <th className="py-3 px-3 text-right text-2xs font-medium text-ink-faint">Rate</th>
                  <th className="py-3 px-3 text-right text-2xs font-medium text-ink-faint">Disc.</th>
                  <th className="py-3 px-3 text-right text-2xs font-medium text-ink-faint">Taxable</th>
                  <th className="py-3 px-3 text-right text-2xs font-medium text-ink-faint">GST</th>
                  <th className="py-3 pl-3 text-right text-2xs font-medium text-ink-faint">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((it, i) => {
                  const a = itemAmounts(it);
                  return (
                    <tr key={it.id} className="border-b border-rule-soft">
                      <td className="py-3 pr-3 text-ink-faint text-xs align-top">{i + 1}</td>
                      <td className="py-3 pr-3 text-ink min-w-[160px] align-top">{it.description}</td>
                      <td className="py-3 px-3 text-ink-soft text-xs align-top">{it.hsn || "—"}</td>
                      <td className="py-3 px-3 text-right align-top">{num(it.qty, it.qty % 1 ? 2 : 0)}</td>
                      <td className="py-3 px-3 text-right align-top">{num(it.rate)}</td>
                      <td className="py-3 px-3 text-right text-ink-soft align-top">
                        {it.discount_pct ? `${it.discount_pct}%` : "—"}
                      </td>
                      <td className="py-3 px-3 text-right align-top">{num(a.taxable)}</td>
                      <td className="py-3 px-3 text-right text-ink-soft whitespace-nowrap align-top">
                        {it.gst_rate}% · {num(a.tax)}
                      </td>
                      <td className="py-3 pl-3 text-right font-medium align-top">{num(a.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* totals */}
          <div className="grid sm:grid-cols-2 gap-8 pt-6">
            <div className="space-y-5 order-2 sm:order-1">
              <div>
                <p className="text-2xs text-ink-faint mb-2">Tax summary</p>
                <table className="text-xs w-full max-w-[16rem]">
                  <thead>
                    <tr className="text-ink-faint border-b border-rule-soft">
                      <th className="text-left font-normal py-1.5">Rate</th>
                      <th className="text-right font-normal py-1.5">Taxable</th>
                      <th className="text-right font-normal py-1.5">Tax</th>
                    </tr>
                  </thead>
                  <tbody>
                    {totals.by_rate.map((s) => (
                      <tr key={s.rate} className="border-b border-rule-soft last:border-0">
                        <td className="py-1.5 text-ink-soft">{s.rate}%</td>
                        <td className="py-1.5 text-right">{num(s.taxable)}</td>
                        <td className="py-1.5 text-right">{num(s.tax)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <p className="text-2xs text-ink-faint">Amount in words</p>
                <p className="font-serif text-sm text-ink mt-1 leading-relaxed max-w-[20rem]">
                  {amountInWords(invoice.grand_total)}
                </p>
              </div>
            </div>

            <div className="sm:justify-self-end w-full sm:max-w-[17rem] order-1 sm:order-2">
              <dl className="text-sm space-y-2">
                <TotalRow label="Taxable amount" value={invoice.taxable_amount} />
                {invoice.is_igst ? (
                  <TotalRow label="IGST" value={invoice.igst} />
                ) : (
                  <>
                    <TotalRow label="CGST" value={invoice.cgst} />
                    <TotalRow label="SGST" value={invoice.sgst} />
                  </>
                )}
                <TotalRow label="Round off" value={invoice.round_off} />
                <div className="flex items-baseline justify-between pt-3 mt-1 border-t border-ink">
                  <dt className="text-ink">Grand total</dt>
                  <dd className="display text-xl text-ink">{inr(invoice.grand_total)}</dd>
                </div>
                {paid > 0 && (
                  <>
                    <div className="flex justify-between pt-1">
                      <dt className="text-ink-soft">Received</dt>
                      <dd className="tnum text-signal-green">{inr(paid)}</dd>
                    </div>
                    <div className="flex items-baseline justify-between pt-2 border-t border-rule">
                      <dt className="text-ink">Balance due</dt>
                      <dd className={`display text-lg ${balance > 0.01 ? "text-signal-red" : "text-ink"}`}>
                        {inr(balance)}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
            </div>
          </div>

          {/* terms and signature */}
          <div className="grid sm:grid-cols-2 gap-8 mt-8 pt-6 border-t border-rule">
            <div className="space-y-3">
              {invoice.terms && (
                <div>
                  <p className="text-2xs text-ink-faint mb-1">Terms</p>
                  <p className="text-xs text-ink-soft whitespace-pre-line leading-relaxed max-w-[22rem]">
                    {invoice.terms}
                  </p>
                </div>
              )}
              {invoice.notes && <p className="font-serif text-xs text-ink-soft italic">{invoice.notes}</p>}
              <PayTo business={business} amount={balance} invoiceNo={invoice.invoice_no} />
            </div>
            <div className="sm:text-right flex flex-col sm:items-end justify-end">
              <div className="h-14 flex items-end sm:justify-center w-48">
                {business.signature_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={business.signature_url} alt="Authorised signature" className="max-h-14 max-w-full object-contain" />
                )}
              </div>
              <p className="text-xs text-ink border-t border-rule-strong pt-2 w-48 sm:text-center">
                For {business.business_name}
              </p>
              <p className="text-2xs text-ink-faint mt-1">Authorised signatory</p>
            </div>
          </div>
        </div>
      </article>

      {/* --------------------------- payment history --------------------------- */}
      <Card className="no-print mt-6" title="Payments against this invoice" padded={false}>
        {receipts.length === 0 ? (
          <EmptyState
            title="Nothing received yet"
            body={balance > 0.01 ? "Record a receipt when the customer pays." : undefined}
          />
        ) : (
          <div className="px-5 pb-4">
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Receipt</Th>
                    <Th>Date</Th>
                    <Th>Mode</Th>
                    <Th>Reference</Th>
                    <Th right>Put against this</Th>
                    <Th right>Receipt total</Th>
                  </tr>
                </thead>
                <tbody>
                  {receipts.map((p) => {
                    const allocated = p.allocations
                      .filter((a) => a.target_id === invoice.id)
                      .reduce((s, a) => s + a.amount, 0);
                    return (
                      <tr key={p.id} className="hover:bg-canvas/60">
                        <Td className="whitespace-nowrap">
                          <Link href={`/payments/${p.id}`} className="text-bottle-700 hover:underline underline-offset-2">
                            {p.voucher_no}
                          </Link>
                        </Td>
                        <Td className="text-ink-muted whitespace-nowrap">{fmtDate(p.payment_date)}</Td>
                        <Td className="text-ink-soft capitalize">{p.mode}</Td>
                        <Td className="text-xs text-ink-muted">{p.reference ?? "—"}</Td>
                        <Td right>
                          <Money value={allocated} tone="good" bold />
                        </Td>
                        <Td right>
                          <Money value={p.amount} />
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          </div>
        )}
      </Card>

      <div className="no-print mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-2xs text-ink-faint">
          Raised {fmtDateTime(invoice.created_at)}
          {invoice.updated_at !== invoice.created_at && `, last edited ${fmtDateTime(invoice.updated_at)}`}
        </p>
        {status !== "cancelled" && store.allows("invoice.cancel") && (
          <button className="btn btn-danger btn-sm" onClick={() => setConfirmCancel(true)}>
            Cancel invoice
          </button>
        )}
      </div>

      <DeleteRecord kind="invoice" id={invoice.id} name={invoice.invoice_no} redirect="/invoices" />

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this invoice?"
        body={
          paid > 0
            ? `${inr(paid)} has already come in against this invoice. Cancelling keeps the invoice and the receipts on record, and takes it out of your sales and receivables.`
            : "The invoice stays on record and comes out of your sales and receivables. Financial records are never deleted."
        }
        confirmLabel="Cancel invoice"
        requireReason
        onCancel={() => setConfirmCancel(false)}
        onConfirm={(reason) => {
          store.cancelInvoice(invoice.id, reason);
          setConfirmCancel(false);
          toast("Invoice cancelled");
        }}
      />
      {toastNode}
    </>
  );
}

function Strip({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "good" | "bad" | "muted";
}) {
  const t =
    tone === "good"
      ? "text-signal-green"
      : tone === "bad"
      ? "text-signal-red"
      : tone === "muted"
      ? "text-ink-muted"
      : "text-ink";
  return (
    <div className="px-4 py-3.5">
      <div className="text-2xs text-ink-muted">{label}</div>
      <div className={`display text-base sm:text-lg mt-1 ${t}`}>{value}</div>
    </div>
  );
}

function TotalRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="tnum text-ink">{inr(value)}</dd>
    </div>
  );
}
