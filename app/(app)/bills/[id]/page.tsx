"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import DeleteRecord from "@/components/DeleteRecord";
import { billStatus, paidAgainst } from "@/lib/calc";
import { daysBetween, fmtDate, fmtDateTime, inr, today } from "@/lib/format";
import { printPage } from "@/lib/export";
import { billAttachmentUrl, explain } from "@/lib/supabase/queries";
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Money,
  PageHeader,
  Pill,
  StatTile,
  StatusBadge,
  Table,
  TableWrap,
  Td,
  Th,
  useToast,
} from "@/components/ui";
import { IconAttach, IconEdit, IconPrint, IconWallet } from "@/components/icons";

export default function BillDetailPage() {
  const params = useParams<{ id: string }>();
  const store = useStore();
  const { toast, toastNode } = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const bill = store.bills.find((b) => b.id === params.id);
  const vendor = store.vendors.find((v) => v.id === bill?.vendor_id);

  const paid = useMemo(() => (bill ? paidAgainst(bill.id, store.payments) : 0), [bill, store.payments]);
  const status = useMemo(() => (bill ? billStatus(bill, store.payments) : "unpaid"), [bill, store.payments]);
  const vouchers = useMemo(
    () =>
      bill
        ? store.payments
            .filter((p) => p.allocations.some((a) => a.target_id === bill.id))
            .sort((a, b) => (a.payment_date < b.payment_date ? 1 : -1))
        : [],
    [bill, store.payments]
  );

  if (!bill) {
    return (
      <Card>
        <EmptyState
          title="Bill not found"
          action={
            <Link href="/bills" className="btn btn-primary">
              Back to bills
            </Link>
          }
        />
      </Card>
    );
  }

  const balance = status === "cancelled" ? 0 : bill.total_amount - paid;
  const overdueDays = Math.max(0, daysBetween(bill.due_date, today()));

  return (
    <>
      <PageHeader
        back={{ href: "/bills", label: "Purchase bills" }}
        title={bill.vendor_invoice_no}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {vendor ? (
              <Link href={`/vendors/${vendor.id}`} className="font-medium text-ink-soft hover:underline">
                {vendor.name}
              </Link>
            ) : (
              "—"
            )}
            <StatusBadge status={status} />
            {balance > 0.01 && overdueDays > 0 && <Pill tone="red">{overdueDays} days overdue</Pill>}
          </span>
        }
        actions={
          <>
            <button className="btn btn-secondary btn-sm" onClick={printPage}>
              <IconPrint className="w-4 h-4" />
              Print
            </button>
            {status !== "cancelled" && store.allows("bill.manage") && (
              <Link href={`/bills/${bill.id}/edit`} className="btn btn-secondary btn-sm">
                <IconEdit className="w-4 h-4" />
                Edit
              </Link>
            )}
            {balance > 0.01 && store.allows("payment.record") && (
              <Link
                href={`/payments/new?direction=out&party=${bill.vendor_id}&bill=${bill.id}`}
                className="btn btn-primary btn-sm"
              >
                <IconWallet className="w-4 h-4" />
                Pay this bill
              </Link>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label="Bill amount" value={inr(bill.total_amount)} />
        <StatTile label="Paid" value={inr(paid)} tone={paid > 0 ? "good" : "default"} />
        <StatTile label="Balance payable" value={inr(balance)} tone={balance > 0.01 ? "warn" : "default"} />
        <StatTile label="Due date" value={fmtDate(bill.due_date)} />
      </div>

      {status === "cancelled" && (
        <div className="mt-4 rounded-lg border border-rule bg-canvas px-4 py-3 text-sm text-ink-soft">
          This bill was cancelled. The record is kept for the audit trail.
        </div>
      )}

      <div className="mt-5 grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2" title="Bill details">
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <Row label="Vendor" value={vendor?.name ?? "—"} />
            <Row label="Vendor GSTIN" value={vendor?.gstin ?? "—"} mono />
            <Row label="Bill number" value={bill.vendor_invoice_no} />
            <Row label="Bill date" value={fmtDate(bill.bill_date)} />
            <Row label="Due date" value={fmtDate(bill.due_date)} />
            <Row
              label="Payment terms"
              value={
                vendor
                  ? vendor.payment_terms_days === 0
                    ? "Immediate"
                    : `${vendor.payment_terms_days} days`
                  : "—"
              }
            />
            <div className="sm:col-span-2">
              <dt className="text-2xs text-ink-faint">Description</dt>
              <dd className="text-ink mt-0.5">{bill.description || "—"}</dd>
            </div>
          </dl>

          <div className="mt-5 pt-4 border-t border-rule-soft">
            <dl className="max-w-xs ml-auto space-y-1.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-soft">Taxable amount</dt>
                <dd className="tabular-nums">{inr(bill.taxable_amount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-soft">GST @ {bill.gst_rate}%</dt>
                <dd className="tabular-nums">{inr(bill.gst_amount)}</dd>
              </div>
              <div className="flex justify-between pt-2 border-t border-rule">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-bold tabular-nums">{inr(bill.total_amount)}</dd>
              </div>
            </dl>
          </div>
        </Card>

        <div className="space-y-5">
          <Card title="Attachment">
            {bill.attachment_name ? (
              <div className="flex items-center gap-3 rounded-lg border border-rule px-3 py-2.5">
                <IconAttach className="w-4 h-4 text-ink-faint shrink-0" />
                <span className="text-sm text-ink-soft truncate flex-1">{bill.attachment_name}</span>
                {bill.attachment_path ? (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={async () => {
                      try {
                        window.open(await billAttachmentUrl(bill.attachment_path!), "_blank", "noopener");
                      } catch (e) {
                        toast(explain(e));
                      }
                    }}
                  >
                    Open
                  </button>
                ) : (
                  <span className="text-2xs text-ink-faint">Uploading…</span>
                )}
              </div>
            ) : (
              <p className="text-sm text-ink-muted">No file attached to this bill.</p>
            )}
          </Card>

          {vendor?.bank_details && (
            <Card title="Vendor bank details">
              <p className="text-sm text-ink-soft whitespace-pre-line">{vendor.bank_details}</p>
            </Card>
          )}
        </div>
      </div>

      <Card className="mt-5" title="Payments made against this bill" padded={false}>
        {vouchers.length === 0 ? (
          <EmptyState title="No payments made yet" />
        ) : (
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Voucher</Th>
                  <Th>Date</Th>
                  <Th>Mode</Th>
                  <Th>Reference</Th>
                  <Th right>Allocated</Th>
                  <Th right>Voucher total</Th>
                </tr>
              </thead>
              <tbody>
                {vouchers.map((p) => {
                  const allocated = p.allocations
                    .filter((a) => a.target_id === bill.id)
                    .reduce((s, a) => s + a.amount, 0);
                  return (
                    <tr key={p.id} className="hover:bg-canvas">
                      <Td className="whitespace-nowrap">
                        <Link href={`/payments/${p.id}`} className="font-semibold text-bottle-700 hover:underline">
                          {p.voucher_no}
                        </Link>
                      </Td>
                      <Td className="text-ink-soft whitespace-nowrap">{fmtDate(p.payment_date)}</Td>
                      <Td className="text-xs text-ink-soft capitalize">{p.mode}</Td>
                      <Td className="text-xs text-ink-soft">{p.reference ?? "—"}</Td>
                      <Td right><Money value={allocated} bold /></Td>
                      <Td right><Money value={p.amount} /></Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Card>

      <div className="no-print mt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-2xs text-ink-faint">Recorded {fmtDateTime(bill.created_at)}</p>
        {status !== "cancelled" && store.allows("bill.manage") && (
          <button className="btn btn-danger btn-sm" onClick={() => setConfirmCancel(true)}>
            Cancel bill
          </button>
        )}
      </div>

      <DeleteRecord kind="bill" id={bill.id} name={bill.vendor_invoice_no} redirect="/bills" />

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this purchase bill?"
        body={
          paid > 0
            ? `${inr(paid)} has already been paid against this bill. Cancelling keeps the bill and payments on record, but removes it from purchases and payables.`
            : "The bill stays on record and is removed from purchases and payables. Financial records are never deleted."
        }
        confirmLabel="Cancel bill"
        requireReason
        onCancel={() => setConfirmCancel(false)}
        onConfirm={(reason) => {
          store.cancelBill(bill.id, reason);
          setConfirmCancel(false);
          toast("Bill cancelled");
        }}
      />
      {toastNode}
    </>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-2xs text-ink-faint">{label}</dt>
      <dd className={`text-ink mt-0.5 ${mono ? "font-mono text-xs" : ""}`}>{value}</dd>
    </div>
  );
}
