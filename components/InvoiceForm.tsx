"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useStore, type NewInvoiceInput } from "@/lib/store";
import { invoiceTotals, itemAmounts } from "@/lib/calc";
import { addDays, fmtDate, inr, today } from "@/lib/format";
import { GST_RATES } from "@/lib/constants";
import { fmtQty, stockLevels } from "@/lib/inventory";
import TrialBanner from "./TrialBanner";
import type { Invoice, InvoiceItem } from "@/lib/types";
import { Card, Field, PageHeader, Pill, Select, useToast } from "./ui";
import { IconClose, IconPlus } from "./icons";

function blankItem(): InvoiceItem {
  return {
    id: `new-${Math.random().toString(36).slice(2, 8)}`,
    description: "",
    hsn: "",
    qty: 1,
    rate: 0,
    discount_pct: 0,
    gst_rate: 18,
  };
}

export default function InvoiceForm({ existing }: { existing?: Invoice }) {
  const store = useStore();
  const router = useRouter();
  const { toast, toastNode } = useToast();

  const activeCustomers = useMemo(
    () => store.customers.filter((c) => c.active || c.id === existing?.customer_id),
    [store.customers, existing]
  );

  const [customerId, setCustomerId] = useState(existing?.customer_id ?? "");
  const [invoiceDate, setInvoiceDate] = useState(existing?.invoice_date ?? today());
  const [dueDate, setDueDate] = useState(existing?.due_date ?? "");
  const [dueDateTouched, setDueDateTouched] = useState(Boolean(existing));
  const [items, setItems] = useState<InvoiceItem[]>(existing?.items ?? [blankItem()]);
  const [terms, setTerms] = useState(existing?.terms ?? store.business.default_terms ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? store.business.default_notes ?? "");
  const [error, setError] = useState<string | null>(null);

  const quota = store.invoiceQuota;
  const blockedByLimit = !existing && quota.reached;

  // Stock on hand per product, with this invoice's own quantity added back
  // when editing, so the hint shows what is really available to it.
  const stock = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of stockLevels({
      products: store.products,
      invoices: store.invoices,
      bills: store.bills,
      stockAdjustments: store.stockAdjustments,
    })) {
      map.set(l.product.id, l.onHand);
    }
    if (existing && existing.status !== "draft" && existing.status !== "cancelled") {
      for (const it of existing.items) {
        if (it.product_id) map.set(it.product_id, (map.get(it.product_id) ?? 0) + it.qty);
      }
    }
    return map;
  }, [store.products, store.invoices, store.bills, store.stockAdjustments, existing]);

  const pickable = useMemo(
    () => store.products.filter((p) => p.active || items.some((it) => it.product_id === p.id)),
    [store.products, items]
  );

  function pickProduct(itemId: string, productId: string) {
    const p = store.products.find((x) => x.id === productId);
    if (!p) {
      setItem(itemId, { product_id: undefined });
      return;
    }
    setItem(itemId, {
      product_id: p.id,
      description: p.name,
      hsn: p.hsn ?? "",
      rate: p.sale_rate,
      gst_rate: p.gst_rate,
    });
    setError(null);
  }

  const customer = store.customers.find((c) => c.id === customerId);
  const isIgst = !!customer && customer.state !== store.business.state;

  // Due date follows the customer's payment terms until edited by hand.
  const effectiveDueDate = useMemo(() => {
    if (dueDateTouched && dueDate) return dueDate;
    if (!customer) return dueDate || invoiceDate;
    return addDays(invoiceDate, customer.payment_terms_days);
  }, [dueDateTouched, dueDate, customer, invoiceDate]);

  const totals = useMemo(() => invoiceTotals(items, isIgst), [items, isIgst]);
  const invoiceNo = existing?.invoice_no ?? store.nextInvoiceNo();

  function setItem(id: string, patch: Partial<InvoiceItem>) {
    setItems((list) => list.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }

  function validate(): string | null {
    if (!customerId) return "Select a customer.";
    const filled = items.filter((it) => it.description.trim());
    if (filled.length === 0) return "Add at least one item or service.";
    if (filled.some((it) => it.qty <= 0)) return "Quantity must be more than zero.";
    if (totals.grand_total <= 0) return "Invoice total must be more than zero.";
    return null;
  }

  function save(status: "draft" | "sent") {
    if (blockedByLimit) {
      setError(`Your free-trial limit of ${quota.limit} invoices is used up. Contact BillBook support to continue.`);
      return;
    }
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    const payload: NewInvoiceInput = {
      invoice_date: invoiceDate,
      due_date: effectiveDueDate,
      customer_id: customerId,
      items: items.filter((it) => it.description.trim()),
      terms: terms || undefined,
      notes: notes || undefined,
      status,
    };
    if (existing) {
      store.updateInvoice(existing.id, payload);
      toast("Invoice updated");
      router.push(`/invoices/${existing.id}`);
    } else {
      const created = store.createInvoice(payload);
      toast(status === "draft" ? "Draft saved" : "Invoice created");
      router.push(`/invoices/${created.id}`);
    }
  }

  return (
    <>
      <PageHeader
        back={existing ? { href: `/invoices/${existing.id}`, label: "Invoice" } : { href: "/invoices", label: "Invoices" }}
        title={existing ? `Edit ${existing.invoice_no}` : "New sales invoice"}
        subtitle={
          existing ? (
            "Changes are recorded in the audit trail."
          ) : (
            <>
              Invoice number <strong className="text-ink-soft">{invoiceNo}</strong> will be assigned automatically.
            </>
          )
        }
      />

      {!existing && <TrialBanner className="mb-5" />}

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <Card title="Invoice details">
            <div className="space-y-4">
              <Field label="Customer" required>
                {activeCustomers.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-rule-strong p-4 text-center">
                    <p className="text-sm text-ink-soft">No customers yet.</p>
                    <Link href="/customers" className="btn btn-secondary btn-sm mt-2">
                      Add a customer first
                    </Link>
                  </div>
                ) : (
                  <Select
                    value={customerId}
                    onChange={(e) => {
                      setCustomerId(e.target.value);
                      setError(null);
                      setDueDateTouched(false);
                    }}
                  >
                    <option value="">Select a customer…</option>
                    {activeCustomers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {c.state}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>

              {customer && (
                <div className="flex flex-wrap gap-2 text-xs">
                  <Pill tone={isIgst ? "amber" : "brand"}>{isIgst ? "IGST (inter-state)" : "CGST + SGST"}</Pill>
                  <Pill>
                    Terms: {customer.payment_terms_days === 0 ? "immediate" : `${customer.payment_terms_days} days`}
                  </Pill>
                  {customer.gstin && <Pill>GSTIN {customer.gstin}</Pill>}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Invoice date" required hint="Defaults to today, editable">
                  <input
                    className="input"
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => {
                      setInvoiceDate(e.target.value);
                      setDueDateTouched(false);
                    }}
                  />
                </Field>
                <Field
                  label="Due date"
                  required
                  hint={!dueDateTouched && customer ? `Auto: ${fmtDate(effectiveDueDate)}` : undefined}
                >
                  <input
                    className="input"
                    type="date"
                    value={effectiveDueDate}
                    min={invoiceDate}
                    onChange={(e) => {
                      setDueDate(e.target.value);
                      setDueDateTouched(true);
                    }}
                  />
                </Field>
              </div>
            </div>
          </Card>

          <Card title="Items & services" action={<span className="text-xs text-ink-muted">{items.length} line{items.length > 1 ? "s" : ""}</span>}>
            <div className="space-y-5">
              {items.map((it, idx) => {
                const a = itemAmounts(it);
                return (
                  <div key={it.id} className="pb-5 border-b border-rule-soft last:border-0 last:pb-0">
                    <div className="flex items-start gap-3">
                      <span className="mt-[34px] text-xs text-ink-faint shrink-0 w-3 text-right">{idx + 1}</span>
                      <div className="flex-1 min-w-0 space-y-3">
                        {pickable.length > 0 && (
                          <Field label="From inventory" hint={undefined}>
                            <Select value={it.product_id ?? ""} onChange={(e) => pickProduct(it.id, e.target.value)}>
                              <option value="">Not from inventory (type below)</option>
                              {pickable.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                  {p.sku ? ` (${p.sku})` : ""} · {fmtQty(stock.get(p.id) ?? 0)} {p.unit} in stock
                                </option>
                              ))}
                            </Select>
                          </Field>
                        )}
                        <div className="grid sm:grid-cols-[1fr,120px] gap-3">
                          <Field label="Item / service description" required>
                            <input
                              className="input"
                              value={it.description}
                              onChange={(e) => {
                                setItem(it.id, { description: e.target.value });
                                setError(null);
                              }}
                              placeholder="e.g. MS Angle 50x50x6 (per kg)"
                            />
                          </Field>
                          <Field label="HSN / SAC">
                            <input
                              className="input"
                              value={it.hsn ?? ""}
                              onChange={(e) => setItem(it.id, { hsn: e.target.value })}
                              placeholder="7216"
                              inputMode="numeric"
                            />
                          </Field>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <Field label="Quantity" required>
                            <input
                              className="input"
                              type="number"
                              min={0}
                              step="any"
                              value={it.qty}
                              onChange={(e) => setItem(it.id, { qty: Number(e.target.value) })}
                            />
                          </Field>
                          <Field label="Rate" required>
                            <input
                              className="input"
                              type="number"
                              min={0}
                              step="0.01"
                              value={it.rate}
                              onChange={(e) => setItem(it.id, { rate: Number(e.target.value) })}
                            />
                          </Field>
                          <Field label="Discount %">
                            <input
                              className="input"
                              type="number"
                              min={0}
                              max={100}
                              step="0.01"
                              value={it.discount_pct}
                              onChange={(e) => setItem(it.id, { discount_pct: Number(e.target.value) })}
                            />
                          </Field>
                          <Field label="GST rate">
                            <Select
                              value={String(it.gst_rate)}
                              onChange={(e) => setItem(it.id, { gst_rate: Number(e.target.value) })}
                            >
                              {GST_RATES.map((r) => (
                                <option key={r} value={r}>
                                  {r}%
                                </option>
                              ))}
                            </Select>
                          </Field>
                        </div>
                        {it.product_id && (stock.get(it.product_id) ?? 0) < it.qty && (
                          <p className="text-xs text-signal-ochre">
                            Only {fmtQty(Math.max(stock.get(it.product_id) ?? 0, 0))}{" "}
                            {store.products.find((p) => p.id === it.product_id)?.unit} in stock. You can still save this
                            invoice; stock will show as short until more is received.
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-ink-muted pt-1">
                          <span>Taxable: <strong className="text-ink-soft">{inr(a.taxable)}</strong></span>
                          <span>GST: <strong className="text-ink-soft">{inr(a.tax)}</strong></span>
                          <span className="ml-auto">Line total: <strong className="text-ink">{inr(a.total)}</strong></span>
                        </div>
                      </div>
                      {items.length > 1 && (
                        <button
                          onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))}
                          className="mt-2 p-1.5 text-ink-faint hover:text-signal-red shrink-0"
                          aria-label={`Remove item ${idx + 1}`}
                        >
                          <IconClose className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              <button className="btn btn-ghost -ml-3" onClick={() => setItems((l) => [...l, blankItem()])}>
                <IconPlus className="w-4 h-4" />
                Add another item
              </button>
            </div>
          </Card>

          <Card title="Terms & notes">
            <div className="space-y-4">
              <Field label="Terms and conditions">
                <textarea
                  className="input py-2 min-h-[90px]"
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  placeholder="Payment terms, interest on delay, jurisdiction…"
                />
              </Field>
              <Field label="Notes" hint="Shown at the bottom of the invoice">
                <textarea
                  className="input py-2 min-h-[64px]"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Thank you for your business."
                />
              </Field>
            </div>
          </Card>
        </div>

        {/* summary rail */}
        <div className="lg:sticky lg:top-8 h-max space-y-4">
          <Card title="Summary">
            <dl className="space-y-2 text-sm">
              <Row label="Taxable amount" value={inr(totals.taxable_amount)} />
              {isIgst ? (
                <Row label="IGST" value={inr(totals.igst)} />
              ) : (
                <>
                  <Row label="CGST" value={inr(totals.cgst)} />
                  <Row label="SGST" value={inr(totals.sgst)} />
                </>
              )}
              <Row label="Round off" value={inr(totals.round_off)} />
              <div className="flex items-baseline justify-between pt-2 border-t border-rule">
                <dt className="font-semibold text-ink">Grand total</dt>
                <dd className="text-lg font-bold text-ink tabular-nums">{inr(totals.grand_total)}</dd>
              </div>
            </dl>

            {totals.by_rate.length > 0 && (
              <div className="mt-4 pt-3 border-t border-rule-soft">
                <p className="text-2xs text-ink-faint mb-1.5">
                  Tax by slab
                </p>
                <ul className="space-y-1 text-xs text-ink-soft">
                  {totals.by_rate.map((s) => (
                    <li key={s.rate} className="flex justify-between">
                      <span>
                        {s.rate}% on {inr(s.taxable)}
                      </span>
                      <span className="tabular-nums">{inr(s.tax)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-lg bg-signal-redsoft border border-signal-red/20 px-3 py-2 text-sm text-signal-red">
                {error}
              </div>
            )}

            <div className="mt-4 space-y-2">
              <button className="btn btn-primary w-full" disabled={blockedByLimit} onClick={() => save("sent")}>
                {existing ? "Save invoice" : "Create invoice"}
              </button>
              {(!existing || existing.status === "draft") && (
                <button className="btn btn-secondary w-full" disabled={blockedByLimit} onClick={() => save("draft")}>
                  Save as draft
                </button>
              )}
              <button
                className="btn btn-secondary w-full"
                onClick={() => router.push(existing ? `/invoices/${existing.id}` : "/invoices")}
              >
                Cancel
              </button>
            </div>
          </Card>
        </div>
      </div>
      {toastNode}
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="tabular-nums text-ink">{value}</dd>
    </div>
  );
}
