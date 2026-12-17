"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { openBills, openInvoices } from "@/lib/selectors";
import { r2 } from "@/lib/calc";
import { fmtDate, inr, today } from "@/lib/format";
import type { PaymentMode } from "@/lib/types";
import {
  Card,
  EmptyState,
  Field,
  Money,
  PageHeader,
  Pill,
  Select,
  useToast,
} from "@/components/ui";
import { IconCheck, IconWarning } from "@/components/icons";

const MODES: { id: PaymentMode; label: string }[] = [
  { id: "cash", label: "Cash" },
  { id: "upi", label: "UPI" },
  { id: "bank", label: "Bank transfer" },
  { id: "cheque", label: "Cheque" },
  { id: "other", label: "Other" },
];

export default function NewPaymentPage() {
  const store = useStore();
  const router = useRouter();
  const search = useSearchParams();
  const { toast, toastNode } = useToast();

  const editId = search.get("edit");
  const editing = editId ? store.payments.find((p) => p.id === editId) : undefined;
  const direction = (editing?.direction ?? (search.get("direction") === "out" ? "out" : "in")) as "in" | "out";
  const presetParty = editing?.party_id ?? search.get("party") ?? "";
  const presetDoc = search.get("invoice") ?? search.get("bill") ?? "";

  const [partyId, setPartyId] = useState(presetParty);
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<PaymentMode>("bank");
  const [reference, setReference] = useState("");
  const [remarks, setRemarks] = useState("");
  const [alloc, setAlloc] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const filled = useRef(false);
  useEffect(() => {
    if (!editing || filled.current) return;
    filled.current = true;
    setPartyId(editing.party_id);
    setDate(editing.payment_date);
    setAmount(String(editing.amount));
    setMode(editing.mode);
    setReference(editing.reference ?? "");
    setRemarks(editing.remarks ?? "");
    setAlloc(Object.fromEntries(editing.allocations.map((a) => [a.target_id, a.amount.toFixed(2)])));
  }, [editing]);

  const isIn = direction === "in";
  const parties = isIn
    ? store.customers.filter((c) => c.active || c.id === presetParty)
    : store.vendors.filter((v) => v.active || v.id === presetParty);
  const party = parties.find((p) => p.id === partyId);

  // When editing, this payment's own allocations are taken back out first, so
  // the documents it settled show their balance as if it had not been made.
  const view = useMemo(
    () => (editing ? { ...store, payments: store.payments.filter((p) => p.id !== editing.id) } : store),
    [store, editing]
  );

  const openDocs = useMemo(() => {
    if (!partyId) return [];
    if (isIn) {
      return openInvoices(view)
        .filter((r) => r.invoice.customer_id === partyId)
        .map((r) => ({
          id: r.invoice.id,
          no: r.invoice.invoice_no,
          date: r.invoice.invoice_date,
          due: r.invoice.due_date,
          balance: r.balance,
          overdue: r.daysOverdue,
        }));
    }
    return openBills(view)
      .filter((r) => r.bill.vendor_id === partyId)
      .map((r) => ({
        id: r.bill.id,
        no: r.bill.vendor_invoice_no,
        date: r.bill.bill_date,
        due: r.bill.due_date,
        balance: r.balance,
        overdue: r.daysOverdue,
      }));
  }, [partyId, isIn, view]);

  // Pre-fill from an invoice/bill the user came in from.
  useEffect(() => {
    if (!presetDoc || !openDocs.length) return;
    const doc = openDocs.find((d) => d.id === presetDoc);
    if (!doc) return;
    setAlloc({ [doc.id]: doc.balance.toFixed(2) });
    setAmount(doc.balance.toFixed(2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetDoc, openDocs.length]);

  const amountNum = Number(amount) || 0;
  const allocatedTotal = useMemo(
    () => Object.values(alloc).reduce((s, v) => r2(s + (Number(v) || 0)), 0),
    [alloc]
  );
  const unallocated = r2(amountNum - allocatedTotal);

  function setAllocation(id: string, value: string, max: number) {
    const n = Number(value);
    const capped = Number.isFinite(n) && n > max ? String(max.toFixed(2)) : value;
    setAlloc((a) => ({ ...a, [id]: capped }));
    setError(null);
  }

  /** Spread the entered amount over the oldest open documents first. */
  function autoAllocate() {
    let left = amountNum;
    const next: Record<string, string> = {};
    for (const d of openDocs) {
      if (left <= 0.01) break;
      const take = Math.min(left, d.balance);
      next[d.id] = take.toFixed(2);
      left = r2(left - take);
    }
    setAlloc(next);
    setError(null);
  }

  function payFullOutstanding() {
    const total = openDocs.reduce((s, d) => r2(s + d.balance), 0);
    setAmount(total.toFixed(2));
    const next: Record<string, string> = {};
    for (const d of openDocs) next[d.id] = d.balance.toFixed(2);
    setAlloc(next);
    setError(null);
  }

  function save() {
    if (!partyId) return setError(isIn ? "Select a customer." : "Select a vendor.");
    if (amountNum <= 0) return setError("Enter the amount.");
    if (allocatedTotal > amountNum + 0.01)
      return setError("Allocated amount is more than the payment amount.");
    if ((mode === "bank" || mode === "upi" || mode === "cheque") && !reference.trim())
      return setError("Enter the transaction, UPI or cheque reference.");

    if (editing) {
      store.updatePayment(editing.id, {
        direction,
        party_id: partyId,
        payment_date: date,
        amount: amountNum,
        mode,
        reference: reference.trim() || undefined,
        remarks: remarks.trim() || undefined,
        allocations: Object.entries(alloc)
          .map(([target_id, v]) => ({ target_id, amount: Number(v) || 0 }))
          .filter((a) => a.amount > 0),
      });
      toast("Payment updated");
      router.push(`/payments/${editing.id}`);
      return;
    }
    const created = store.createPayment({
      direction,
      party_id: partyId,
      payment_date: date,
      amount: amountNum,
      mode,
      reference: reference.trim() || undefined,
      remarks: remarks.trim() || undefined,
      allocations: Object.entries(alloc)
        .map(([target_id, v]) => ({ target_id, amount: Number(v) || 0 }))
        .filter((a) => a.amount > 0),
    });
    toast(isIn ? "Receipt recorded" : "Payment recorded");
    router.push(`/payments/${created.id}`);
  }

  if (!store.allows("payment.record")) {
    return (
      <Card>
        <EmptyState
          title="You don't have permission to record payments"
          body="Ask your admin to change your role if you need access."
          action={
            <Link href="/payments" className="btn btn-secondary">
              Back to payments
            </Link>
          }
        />
      </Card>
    );
  }

  const voucherNo = store.nextVoucherNo(direction);
  const totalOutstanding = openDocs.reduce((s, d) => s + d.balance, 0);

  return (
    <>
      <PageHeader
        back={{ href: "/payments", label: "Payments" }}
        title={editing ? `Edit ${editing.voucher_no}` : isIn ? "Record customer payment" : "Record vendor payment"}
        subtitle={
          editing ? (
            <>Changes replace this entry. The {isIn ? "receipt" : "voucher"} number stays the same.</>
          ) : (
            <>
              {isIn ? "Receipt" : "Voucher"} number <strong className="text-ink-soft">{voucherNo}</strong> will be
              assigned automatically.
            </>
          )
        }
        actions={
          editing ? undefined : (
          <div className="inline-flex p-1 bg-rule-soft rounded-lg">
            <Link
              href="/payments/new?direction=in"
              className={`rounded-lg px-3 py-2 text-sm font-medium ${
                isIn ? "bg-white text-bottle-700 shadow-sm" : "text-ink-soft"
              }`}
            >
              Money in
            </Link>
            <Link
              href="/payments/new?direction=out"
              className={`rounded-lg px-3 py-2 text-sm font-medium ${
                !isIn ? "bg-white text-bottle-700 shadow-sm" : "text-ink-soft"
              }`}
            >
              Money out
            </Link>
          </div>
          )
        }
      />

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <Card title="Payment details">
            <div className="space-y-4">
              <Field label={isIn ? "Customer" : "Vendor"} required>
                {parties.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-rule-strong p-4 text-center">
                    <p className="text-sm text-ink-soft">No {isIn ? "customers" : "vendors"} yet.</p>
                    <Link href={isIn ? "/customers" : "/vendors"} className="btn btn-secondary btn-sm mt-2">
                      Add one first
                    </Link>
                  </div>
                ) : (
                  <Select
                    value={partyId}
                    onChange={(e) => {
                      setPartyId(e.target.value);
                      setAlloc({});
                      setError(null);
                    }}
                  >
                    <option value="">Select…</option>
                    {parties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>

              {party && (
                <div className="flex flex-wrap gap-2">
                  <Pill tone={totalOutstanding > 0 ? "brand" : "green"}>
                    {totalOutstanding > 0
                      ? `${inr(totalOutstanding)} outstanding across ${openDocs.length} ${
                          isIn ? "invoices" : "bills"
                        }`
                      : "Nothing outstanding"}
                  </Pill>
                  <Pill>{party.mobile}</Pill>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Payment date" required>
                  <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </Field>
                <Field label={isIn ? "Amount received" : "Amount paid"} required>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step="0.01"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      setError(null);
                    }}
                    placeholder="0.00"
                    inputMode="decimal"
                  />
                </Field>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Payment mode" required>
                  <Select value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)}>
                    {MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label="Reference / transaction number"
                  required={mode !== "cash" && mode !== "other"}
                  hint={
                    mode === "cheque"
                      ? "Cheque number and bank"
                      : mode === "upi"
                      ? "UPI transaction ID"
                      : mode === "bank"
                      ? "NEFT / RTGS / IMPS reference"
                      : "Optional"
                  }
                >
                  <input
                    className="input"
                    value={reference}
                    onChange={(e) => {
                      setReference(e.target.value);
                      setError(null);
                    }}
                    placeholder={mode === "cheque" ? "CHQ-114509" : "NEFT-HDFC-882311"}
                  />
                </Field>
              </div>

              <Field label="Remarks">
                <textarea
                  className="input py-2 min-h-[64px]"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Anything worth noting about this payment"
                />
              </Field>
            </div>
          </Card>

          <Card
            title={isIn ? "Allocate against invoices" : "Allocate against bills"}
            action={
              openDocs.length > 0 ? (
                <div className="flex gap-2">
                  <button className="btn btn-secondary btn-sm" onClick={autoAllocate} disabled={amountNum <= 0}>
                    Auto-allocate
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={payFullOutstanding}>
                    Settle all
                  </button>
                </div>
              ) : undefined
            }
          >
            {!partyId ? (
              <p className="text-sm text-ink-muted">
                Select a {isIn ? "customer" : "vendor"} to see their open {isIn ? "invoices" : "bills"}.
              </p>
            ) : openDocs.length === 0 ? (
              <div className="rounded-lg bg-bottle-50 border border-bottle-100 px-3 py-2.5 text-sm text-signal-green">
                Nothing outstanding. The full amount will be recorded as an advance on account.
              </div>
            ) : (
              <div className="-mx-5 border-t border-rule">
                {openDocs.map((d) => {
                  const value = alloc[d.id] ?? "";
                  const n = Number(value) || 0;
                  const full = n >= d.balance - 0.01;
                  return (
                    <div
                      key={d.id}
                      className={`px-5 py-3.5 border-b border-rule-soft ${n > 0 ? "bg-bottle-50/60" : ""}`}
                    >
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="text-ink">{d.no}</span>
                        {d.overdue > 0 ? (
                          <span className="text-2xs text-signal-red">{d.overdue} days late</span>
                        ) : (
                          <span className="text-2xs text-ink-faint">due {fmtDate(d.due)}</span>
                        )}
                        {full && n > 0 && (
                          <span className="inline-flex items-center gap-1 text-2xs text-signal-green">
                            <IconCheck className="w-3.5 h-3.5" /> Settles in full
                          </span>
                        )}
                        <span className="ml-auto text-xs text-ink-muted">
                          Balance <span className="text-ink tnum">{inr(d.balance)}</span>
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-center gap-1.5">
                        <input
                          className="input max-w-[150px]"
                          type="number"
                          min={0}
                          max={d.balance}
                          step="0.01"
                          value={value}
                          onChange={(e) => setAllocation(d.id, e.target.value, d.balance)}
                          placeholder="0.00"
                          inputMode="decimal"
                          aria-label={`Amount allocated to ${d.no}`}
                        />
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => setAllocation(d.id, d.balance.toFixed(2), d.balance)}
                        >
                          Fill balance
                        </button>
                        {n > 0 && (
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => setAlloc((a) => ({ ...a, [d.id]: "" }))}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* summary rail */}
        <div className="lg:sticky lg:top-8 h-max">
          <Card title="Summary">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-soft">{isIn ? "Amount received" : "Amount paid"}</dt>
                <dd className="tabular-nums font-semibold">{inr(amountNum)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-soft">Allocated</dt>
                <dd className="tabular-nums">{inr(allocatedTotal)}</dd>
              </div>
              <div className="flex justify-between pt-2 border-t border-rule">
                <dt className="font-semibold text-ink">
                  {unallocated >= 0 ? "Unallocated (advance)" : "Over-allocated"}
                </dt>
                <dd
                  className={`font-bold tabular-nums ${
                    unallocated < 0 ? "text-signal-red" : unallocated > 0.01 ? "text-signal-ochre" : "text-ink"
                  }`}
                >
                  {inr(Math.abs(unallocated))}
                </dd>
              </div>
            </dl>

            {unallocated > 0.01 && (
              <div className="mt-3 flex gap-2 rounded-lg bg-signal-ochresoft border border-signal-ochre/20 px-3 py-2 text-xs text-signal-ochre">
                <IconWarning className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {inr(unallocated)} will be held as an advance on account and can be allocated to a future{" "}
                  {isIn ? "invoice" : "bill"}.
                </span>
              </div>
            )}

            {error && (
              <div className="mt-3 rounded-lg bg-signal-redsoft border border-signal-red/20 px-3 py-2 text-sm text-signal-red">
                {error}
              </div>
            )}

            <div className="mt-4 space-y-2">
              <button className="btn btn-primary w-full" onClick={save}>
                {editing ? "Save changes" : isIn ? "Record receipt" : "Record payment"}
              </button>
              <button className="btn btn-secondary w-full" onClick={() => router.push("/payments")}>
                Cancel
              </button>
            </div>
          </Card>

          {openDocs.length > 0 && (
            <p className="mt-3 text-2xs text-ink-faint px-1">
              One payment can settle several {isIn ? "invoices" : "bills"}, and one {isIn ? "invoice" : "bill"} can
              receive several payments.
            </p>
          )}
        </div>
      </div>
      {toastNode}
    </>
  );
}
