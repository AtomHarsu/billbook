"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { unallocatedAmount } from "@/lib/calc";
import { amountInWords, fmtDate, fmtDateTime, inr } from "@/lib/format";
import { printPage, shareOnWhatsApp } from "@/lib/export";
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Money,
  Pill,
  Table,
  TableWrap,
  Td,
  Th,
  useToast,
} from "@/components/ui";
import { IconArrowLeft, IconPrint, IconWhatsApp } from "@/components/icons";

export default function PaymentDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const store = useStore();
  const { business } = store;
  const { toast, toastNode } = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const payment = store.payments.find((p) => p.id === params.id);
  const isIn = payment?.direction === "in";
  const party = useMemo(() => {
    if (!payment) return undefined;
    return payment.direction === "in"
      ? store.customers.find((c) => c.id === payment.party_id)
      : store.vendors.find((v) => v.id === payment.party_id);
  }, [payment, store.customers, store.vendors]);

  const lines = useMemo(() => {
    if (!payment) return [];
    return payment.allocations.map((a) => {
      if (payment.direction === "in") {
        const inv = store.invoices.find((i) => i.id === a.target_id);
        return {
          id: a.target_id,
          no: inv?.invoice_no ?? "—",
          date: inv?.invoice_date,
          total: inv?.grand_total ?? 0,
          allocated: a.amount,
          href: `/invoices/${a.target_id}`,
        };
      }
      const bill = store.bills.find((b) => b.id === a.target_id);
      return {
        id: a.target_id,
        no: bill?.vendor_invoice_no ?? "—",
        date: bill?.bill_date,
        total: bill?.total_amount ?? 0,
        allocated: a.amount,
        href: `/bills/${a.target_id}`,
      };
    });
  }, [payment, store.invoices, store.bills]);

  if (!payment) {
    return (
      <Card>
        <EmptyState
          title="Payment entry not found"
          action={
            <Link href="/payments" className="btn btn-primary">
              Back to payments
            </Link>
          }
        />
      </Card>
    );
  }

  const unalloc = unallocatedAmount(payment);
  const title = isIn ? "Payment receipt" : "Payment voucher";

  return (
    <>
      <div className="no-print mb-5">
        <Link
          href={`/payments?tab=${payment.direction}`}
          className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-bottle-700 mb-3"
        >
          <IconArrowLeft className="w-4 h-4" />
          Payments
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-ink">{payment.voucher_no}</h1>
            <Pill tone={isIn ? "green" : "brand"}>{isIn ? "Money in" : "Money out"}</Pill>
            {unalloc > 0.01 && <Pill tone="amber">{inr(unalloc)} unallocated</Pill>}
          </div>
          <div className="flex flex-wrap gap-2">
            {isIn && party?.mobile && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  shareOnWhatsApp(
                    party.mobile,
                    `Dear ${party.contact_person || party.name},\n\n` +
                      `We have received ${inr(payment.amount)} on ${fmtDate(payment.payment_date)} ` +
                      `via ${payment.mode.toUpperCase()}${payment.reference ? ` (${payment.reference})` : ""}.\n` +
                      `Receipt number: ${payment.voucher_no}\n\n` +
                      `Thank you.\n${business.business_name}`
                  )
                }
              >
                <IconWhatsApp className="w-4 h-4" />
                Send receipt
              </button>
            )}
            <button className="btn btn-secondary btn-sm" onClick={printPage}>
              <IconPrint className="w-4 h-4" />
              Print / PDF
            </button>
          </div>
        </div>
      </div>

      {/* the document */}
      <article className="sheet print-plain">
        <div className="p-6 sm:p-10">
          <header className="flex flex-col sm:flex-row sm:justify-between gap-5 pb-6 border-b border-ink">
            <div className="min-w-0">
              <h2 className="font-serif text-xl sm:text-2xl text-ink leading-tight">{business.business_name}</h2>
              {business.address && (
                <p className="text-xs text-ink-soft mt-2 max-w-[18rem] leading-relaxed">{business.address}</p>
              )}
              <div className="text-xs text-ink-soft mt-2 space-y-0.5">
                <p>{business.mobile}</p>
                {business.gstin && (
                  <p>
                    GSTIN <span className="text-ink">{business.gstin}</span>
                  </p>
                )}
              </div>
            </div>
            <div className="sm:text-right shrink-0">
              <p className="font-serif text-lg sm:text-xl text-ink">{title}</p>
              <p className="display text-2xl text-ink mt-1">{payment.voucher_no}</p>
              <p className="text-xs text-ink-soft mt-2">Dated {fmtDate(payment.payment_date)}</p>
            </div>
          </header>

          <div className="grid sm:grid-cols-2 gap-6 py-6 border-b border-rule">
            <div>
              <p className="text-2xs text-ink-faint">{isIn ? "Received from" : "Paid to"}</p>
              <p className="font-serif text-base text-ink mt-1.5">{party?.name ?? "—"}</p>
              {party?.contact_person && <p className="text-xs text-ink-soft mt-0.5">{party.contact_person}</p>}
              <div className="text-xs text-ink-soft mt-1 space-y-0.5">
                {party?.mobile && <p>{party.mobile}</p>}
                {party?.gstin && (
                  <p>
                    GSTIN <span className="text-ink">{party.gstin}</span>
                  </p>
                )}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-xs text-ink-soft space-y-0.5">
                <p>
                  <span className="text-ink-faint">Mode </span>
                  <span className="text-ink capitalize">{payment.mode}</span>
                </p>
                {payment.reference && (
                  <p>
                    <span className="text-ink-faint">Reference </span>
                    <span className="text-ink">{payment.reference}</span>
                  </p>
                )}
              </div>
              <p className={`display text-[1.75rem] mt-3 ${isIn ? "text-signal-green" : "text-ink"}`}>
                {inr(payment.amount)}
              </p>
            </div>
          </div>

          <div className="py-6">
            <p className="text-2xs text-ink-faint mb-3">
              {isIn ? "Allocated against invoices" : "Allocated against bills"}
            </p>
            {lines.length === 0 ? (
              <p className="text-sm text-ink-soft">
                Received on account as an advance — not yet allocated to a specific{" "}
                {isIn ? "invoice" : "bill"}.
              </p>
            ) : (
              <div className="-mx-5 sm:mx-0 px-5 sm:px-0 overflow-x-auto">
                <table className="min-w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-rule">
                      <th className="py-3 pr-3 text-left text-2xs font-medium text-ink-faint">
                        {isIn ? "Invoice" : "Bill"}
                      </th>
                      <th className="py-3 pr-3 text-left text-2xs font-medium text-ink-faint">Date</th>
                      <th className="py-3 pl-3 text-right text-2xs font-medium text-ink-faint">Document total</th>
                      <th className="py-3 pl-3 text-right text-2xs font-medium text-ink-faint">Allocated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => (
                      <tr key={l.id} className="border-b border-rule-soft">
                        <td className="py-3 pr-3">
                          <Link href={l.href} className="font-semibold text-bottle-700 hover:underline print:text-ink">
                            {l.no}
                          </Link>
                        </td>
                        <td className="py-3 px-3 text-ink-soft">{l.date ? fmtDate(l.date) : "—"}</td>
                        <td className="py-3 px-3 text-right tnum">{inr(l.total)}</td>
                        <td className="py-3 pl-3 text-right tnum text-ink">{inr(l.allocated)}</td>
                      </tr>
                    ))}
                    {unalloc > 0.01 && (
                      <tr className="border-b border-rule-soft">
                        <td className="py-3 px-3 text-ink-soft" colSpan={3}>
                          Held as advance on account
                        </td>
                        <td className="py-3 pl-3 text-right tnum text-ink">{inr(unalloc)}</td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-ink">
                      <td className="py-3 pr-3 text-ink" colSpan={3}>
                        Total
                      </td>
                      <td className="py-3 pl-3 text-right tnum text-ink">{inr(payment.amount)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-8 pt-6 border-t border-rule">
            <div className="space-y-4">
              <div>
                <p className="text-2xs text-ink-faint">Amount in words</p>
                <p className="font-serif text-sm text-ink mt-1 leading-relaxed max-w-[20rem]">
                  {amountInWords(payment.amount)}
                </p>
              </div>
              {payment.remarks && (
                <div>
                  <p className="text-2xs text-ink-faint">Remarks</p>
                  <p className="text-xs text-ink-soft mt-1 leading-relaxed">{payment.remarks}</p>
                </div>
              )}
            </div>
            <div className="sm:text-right flex flex-col sm:items-end justify-end">
              <div className="h-14" />
              <p className="text-xs text-ink border-t border-rule-strong pt-2 w-48 sm:text-center">
                For {business.business_name}
              </p>
              <p className="text-2xs text-ink-faint mt-1">Authorised signatory</p>
            </div>
          </div>
        </div>
      </article>

      {lines.length > 0 && (
        <Card className="no-print mt-5" title="Current status of these documents" padded={false}>
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>{isIn ? "Invoice" : "Bill"}</Th>
                  <Th right>Total</Th>
                  <Th right>Allocated here</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.id} className="hover:bg-canvas">
                    <Td>{l.no}</Td>
                    <Td right><Money value={l.total} /></Td>
                    <Td right><Money value={l.allocated} bold /></Td>
                    <Td right>
                      <Link href={l.href} className="text-xs font-semibold text-bottle-700 hover:underline">
                        Open
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        </Card>
      )}

      <div className="no-print mt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-2xs text-ink-faint">Recorded {fmtDateTime(payment.created_at)}</p>
        <div className="flex gap-2">
          {store.allows("payment.record") && (
            <Link href={`/payments/new?edit=${payment.id}`} className="btn btn-secondary btn-sm">
              Edit entry
            </Link>
          )}
          {store.role === "admin" && (
            <button className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(true)}>
              Delete entry
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this payment entry?"
        body={`${inr(payment.amount)} will be removed and the linked ${
          isIn ? "invoice" : "bill"
        } balances will go back up. Only an admin can do this, and the deletion is written to the audit trail.`}
        confirmLabel="Delete entry"
        requireReason
        onCancel={() => setConfirmDelete(false)}
        onConfirm={(reason) => {
          store.deletePayment(payment.id, reason);
          setConfirmDelete(false);
          toast("Payment entry deleted");
          router.push(`/payments?tab=${payment.direction}`);
        }}
      />
      {toastNode}
    </>
  );
}
