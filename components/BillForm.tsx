"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore, type NewBillInput } from "@/lib/store";
import { billTotals } from "@/lib/calc";
import { addDays, fmtDate, inr, today } from "@/lib/format";
import { GST_RATES, GST_STATE_CODES, STATES } from "@/lib/constants";
import { matchProduct } from "@/lib/inventory";
import { matchVendor, prepareScanFile, snapGstRate } from "@/lib/scan";
import { scanBillFile, explain } from "@/lib/supabase/queries";
import type { Bill } from "@/lib/types";
import { Card, Field, Modal, PageHeader, Pill, Select, useToast } from "./ui";
import { IconAttach, IconCamera, IconClose, IconPlus } from "./icons";

interface StockLine {
  id: string;
  product_id?: string;
  description: string;
  qty: number;
}

const lineId = () => `line-${Math.random().toString(36).slice(2, 8)}`;

export default function BillForm({ existing }: { existing?: Bill }) {
  const store = useStore();
  const router = useRouter();
  const search = useSearchParams();
  const { toast, toastNode } = useToast();

  const preselect = search.get("vendor") ?? "";
  const activeVendors = useMemo(
    () => store.vendors.filter((v) => v.active || v.id === existing?.vendor_id),
    [store.vendors, existing]
  );

  const [vendorId, setVendorId] = useState(existing?.vendor_id ?? preselect);
  const [billNo, setBillNo] = useState(existing?.vendor_invoice_no ?? "");
  const [billDate, setBillDate] = useState(existing?.bill_date ?? today());
  const [dueDate, setDueDate] = useState(existing?.due_date ?? "");
  const [dueTouched, setDueTouched] = useState(Boolean(existing));
  const [description, setDescription] = useState(existing?.description ?? "");
  const [taxable, setTaxable] = useState(existing ? String(existing.taxable_amount) : "");
  const [gstRate, setGstRate] = useState(existing?.gst_rate ?? 18);
  const [attachment, setAttachment] = useState(existing?.attachment_name ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<StockLine[]>(() =>
    (existing?.items ?? []).map((it) => ({ id: it.id, product_id: it.product_id, description: it.description, qty: it.qty }))
  );
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [pendingVendor, setPendingVendor] = useState<{ name: string; gstin: string } | null>(null);
  const [vendorModal, setVendorModal] = useState(false);
  const [vendorForm, setVendorForm] = useState({ name: "", mobile: "", gstin: "", state: store.business.state });
  const [vendorError, setVendorError] = useState<string | null>(null);

  const vendor = store.vendors.find((v) => v.id === vendorId);
  const effectiveDue = useMemo(() => {
    if (dueTouched && dueDate) return dueDate;
    if (!vendor) return dueDate || billDate;
    return addDays(billDate, vendor.payment_terms_days);
  }, [dueTouched, dueDate, vendor, billDate]);

  const taxableNum = Number(taxable) || 0;
  const t = billTotals(taxableNum, gstRate);

  const duplicate = useMemo(
    () =>
      store.bills.some(
        (b) =>
          b.id !== existing?.id &&
          b.vendor_id === vendorId &&
          b.vendor_invoice_no.trim().toLowerCase() === billNo.trim().toLowerCase()
      ),
    [store.bills, vendorId, billNo, existing]
  );

  /** Reads a photo or PDF of the vendor's bill and fills in the form from it. */
  async function scan(picked: File) {
    setScanning(true);
    setScanNote(null);
    setError(null);
    setPendingVendor(null);
    try {
      const prepared = await prepareScanFile(picked);
      const bill = await scanBillFile(prepared);
      let found = 0;

      const vendorMatch = matchVendor(activeVendors, { name: bill.vendor_name, gstin: bill.vendor_gstin });
      if (vendorMatch) {
        setVendorId(vendorMatch.id);
        found++;
      } else if (bill.vendor_name) {
        setPendingVendor({ name: bill.vendor_name, gstin: bill.vendor_gstin ?? "" });
      }
      if (bill.invoice_number) {
        setBillNo(bill.invoice_number);
        found++;
      }
      if (bill.invoice_date) {
        setBillDate(bill.invoice_date);
        found++;
      }
      if (bill.due_date) {
        setDueDate(bill.due_date);
        setDueTouched(true);
      } else {
        setDueTouched(false);
      }
      if (bill.taxable_amount) {
        setTaxable(String(bill.taxable_amount));
        found++;
      }
      if (bill.gst_rate !== undefined) setGstRate(snapGstRate(bill.gst_rate));
      if (bill.description) setDescription(bill.description);

      const mapped: StockLine[] = bill.items
        .filter((it) => it.qty > 0)
        .map((it) => ({
          id: lineId(),
          product_id: matchProduct(store.products, it)?.id,
          description: it.description,
          qty: it.qty,
        }));
      setLines(mapped);

      // Keep the original with the bill, as if it had been attached by hand.
      setFile(prepared);
      setAttachment(prepared.name);

      setScanNote({
        tone: found >= 3 ? "ok" : "warn",
        text:
          found >= 3
            ? "Bill read. Check every figure against the original before you record it."
            : "Only some details could be read. Fill in the rest by hand.",
      });
    } catch (e) {
      setScanNote({ tone: "warn", text: (e as Error).message || explain(e) });
    }
    setScanning(false);
  }

  function addScannedVendor() {
    const name = vendorForm.name.trim();
    if (name.length < 2) return setVendorError("Enter the vendor's name.");
    if (!/^\d{10}$/.test(vendorForm.mobile.replace(/\D/g, ""))) return setVendorError("Enter a 10-digit mobile number.");
    const saved = store.saveVendor({
      name,
      mobile: vendorForm.mobile.replace(/\D/g, ""),
      gstin: vendorForm.gstin.trim().toUpperCase() || undefined,
      state: vendorForm.state,
      payment_terms_days: 30,
    });
    setVendorId(saved.id);
    setDueTouched(false);
    setPendingVendor(null);
    setVendorModal(false);
    toast("Vendor added");
  }

  function save() {
    if (!vendorId) return setError("Select a vendor.");
    if (billNo.trim().length < 1) return setError("Enter the vendor's bill or invoice number.");
    if (taxableNum <= 0) return setError("Enter the taxable amount on the bill.");
    if (duplicate) return setError("A bill with this number already exists for this vendor.");

    const payload: NewBillInput = {
      vendor_id: vendorId,
      vendor_invoice_no: billNo.trim(),
      bill_date: billDate,
      due_date: effectiveDue,
      description: description.trim() || undefined,
      taxable_amount: taxableNum,
      gst_rate: gstRate,
      attachment_name: attachment || undefined,
      items: lines
        .filter((l) => l.product_id && l.qty > 0)
        .map((l) => ({ id: l.id, product_id: l.product_id, description: l.description, qty: l.qty })),
    };

    if (existing) {
      store.updateBill(existing.id, payload, file);
      toast("Bill updated");
      router.push(`/bills/${existing.id}`);
    } else {
      const created = store.createBill(payload, file);
      toast("Purchase bill recorded");
      router.push(`/bills/${created.id}`);
    }
  }

  return (
    <>
      <PageHeader
        back={existing ? { href: `/bills/${existing.id}`, label: "Bill" } : { href: "/bills", label: "Purchase bills" }}
        title={existing ? `Edit ${existing.vendor_invoice_no}` : "Record purchase bill"}
        subtitle="Enter the bill exactly as received from your vendor."
      />

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          {!existing && (
            <Card title="Scan a purchase bill">
              <p className="text-sm text-ink-soft">
                Photograph or upload your vendor&apos;s bill. BillBook reads the vendor, bill number, date, amounts and items,
                and fills in the form below. You check it, then record it.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <label className={`btn btn-primary btn-sm cursor-pointer ${scanning ? "opacity-50 pointer-events-none" : ""}`}>
                  <IconCamera className="w-4 h-4" />
                  {scanning ? "Reading the bill…" : "Take a photo"}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    disabled={scanning}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void scan(f);
                    }}
                  />
                </label>
                <label className={`btn btn-secondary btn-sm cursor-pointer ${scanning ? "opacity-50 pointer-events-none" : ""}`}>
                  <IconAttach className="w-4 h-4" />
                  Upload PDF or image
                  <input
                    type="file"
                    accept="application/pdf,image/*"
                    className="hidden"
                    disabled={scanning}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void scan(f);
                    }}
                  />
                </label>
              </div>
              {scanNote && (
                <p
                  className={`mt-3 text-[0.8125rem] border-l-2 pl-3 ${
                    scanNote.tone === "ok" ? "border-signal-green text-signal-green" : "border-signal-ochre text-signal-ochre"
                  }`}
                >
                  {scanNote.text}
                </p>
              )}
              {pendingVendor && (
                <div className="mt-3 rounded-lg bg-signal-ochresoft border border-signal-ochre/20 px-3 py-2.5 text-[0.8125rem] text-signal-ochre flex flex-wrap items-center gap-2">
                  <span className="flex-1 min-w-[12rem]">
                    <strong>{pendingVendor.name}</strong> isn&apos;t in your vendor list.
                  </span>
                  {store.allows("vendor.manage") && (
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        const code = pendingVendor.gstin.slice(0, 2);
                        setVendorForm({
                          name: pendingVendor.name,
                          mobile: "",
                          gstin: pendingVendor.gstin,
                          state: GST_STATE_CODES[code] ?? store.business.state,
                        });
                        setVendorError(null);
                        setVendorModal(true);
                      }}
                    >
                      Add this vendor
                    </button>
                  )}
                </div>
              )}
            </Card>
          )}

          <Card title="Vendor & bill details">
            <div className="space-y-4">
              <Field label="Vendor" required>
                {activeVendors.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-rule-strong p-4 text-center">
                    <p className="text-sm text-ink-soft">No vendors yet.</p>
                    <Link href="/vendors" className="btn btn-secondary btn-sm mt-2">
                      Add a vendor first
                    </Link>
                  </div>
                ) : (
                  <Select
                    value={vendorId}
                    onChange={(e) => {
                      setVendorId(e.target.value);
                      setDueTouched(false);
                      setError(null);
                    }}
                  >
                    <option value="">Select a vendor…</option>
                    {activeVendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} — {v.state}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>

              {vendor && (
                <div className="flex flex-wrap gap-2">
                  <Pill>
                    Terms: {vendor.payment_terms_days === 0 ? "immediate" : `${vendor.payment_terms_days} days`}
                  </Pill>
                  {vendor.gstin && <Pill>GSTIN {vendor.gstin}</Pill>}
                  {vendor.bank_details && <Pill tone="brand">Bank details on file</Pill>}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <Field
                  label="Vendor bill / invoice number"
                  required
                  error={duplicate ? "Already recorded for this vendor" : undefined}
                >
                  <input
                    className="input"
                    value={billNo}
                    onChange={(e) => {
                      setBillNo(e.target.value);
                      setError(null);
                    }}
                    placeholder="e.g. MSS/24-25/418"
                  />
                </Field>
                <Field label="Bill date" required>
                  <input
                    className="input"
                    type="date"
                    value={billDate}
                    onChange={(e) => {
                      setBillDate(e.target.value);
                      setDueTouched(false);
                    }}
                  />
                </Field>
              </div>

              <Field
                label="Payment due date"
                required
                hint={!dueTouched && vendor ? `Auto from vendor terms: ${fmtDate(effectiveDue)}` : undefined}
              >
                <input
                  className="input"
                  type="date"
                  value={effectiveDue}
                  min={billDate}
                  onChange={(e) => {
                    setDueDate(e.target.value);
                    setDueTouched(true);
                  }}
                />
              </Field>

              <Field label="Description">
                <textarea
                  className="input py-2 min-h-[72px]"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What was purchased — e.g. MS Angle & Flat, 3.2 MT"
                />
              </Field>
            </div>
          </Card>

          <Card title="Amount">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Taxable amount" required hint="Amount before GST">
                <input
                  className="input"
                  type="number"
                  min={0}
                  step="0.01"
                  value={taxable}
                  onChange={(e) => {
                    setTaxable(e.target.value);
                    setError(null);
                  }}
                  placeholder="0.00"
                />
              </Field>
              <Field label="GST rate" required>
                <Select value={String(gstRate)} onChange={(e) => setGstRate(Number(e.target.value))}>
                  {GST_RATES.map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Card>

          {(store.products.length > 0 || lines.length > 0) && (
            <Card
              title="Stock received (optional)"
              action={
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setLines((l) => [...l, { id: lineId(), description: "", qty: 1 }])}
                >
                  <IconPlus className="w-4 h-4" />
                  Add line
                </button>
              }
            >
              {lines.length === 0 ? (
                <p className="text-sm text-ink-muted">
                  If this bill is for goods you keep in stock, add the products and quantities received so your
                  inventory goes up.
                </p>
              ) : (
                <div className="space-y-3">
                  {lines.map((l) => (
                    <div key={l.id} className="flex items-start gap-3">
                      <div className="flex-1 min-w-0 grid sm:grid-cols-[1fr,110px] gap-3">
                        <div>
                          <Select
                            value={l.product_id ?? ""}
                            onChange={(e) =>
                              setLines((all) => all.map((x) => (x.id === l.id ? { ...x, product_id: e.target.value || undefined } : x)))
                            }
                            aria-label="Product"
                          >
                            <option value="">Choose the product…</option>
                            {store.products
                              .filter((p) => p.active || p.id === l.product_id)
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.unit})
                                </option>
                              ))}
                          </Select>
                          {l.description && !l.product_id && (
                            <p className="mt-1 text-2xs text-signal-ochre">On the bill: {l.description}. Pick the matching product, or leave it out.</p>
                          )}
                        </div>
                        <input
                          className="input"
                          type="number"
                          min={0}
                          step="any"
                          value={l.qty}
                          aria-label="Quantity"
                          onChange={(e) =>
                            setLines((all) => all.map((x) => (x.id === l.id ? { ...x, qty: Number(e.target.value) } : x)))
                          }
                        />
                      </div>
                      <button
                        onClick={() => setLines((all) => all.filter((x) => x.id !== l.id))}
                        className="mt-2 p-1.5 text-ink-faint hover:text-signal-red shrink-0"
                        aria-label="Remove line"
                      >
                        <IconClose className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <p className="text-2xs text-ink-faint">Only lines with a product chosen change your stock.</p>
                </div>
              )}
              {store.products.length === 0 && (
                <p className="mt-2 text-2xs text-ink-faint">
                  Add products under <Link href="/inventory" className="underline">Inventory</Link> first.
                </p>
              )}
            </Card>
          )}

          <Card title="Original bill attachment">
            {attachment ? (
              <div className="flex items-center gap-3 rounded-lg border border-rule px-3 py-2.5">
                <IconAttach className="w-4 h-4 text-ink-faint shrink-0" />
                <span className="text-sm text-ink-soft truncate flex-1">{attachment}</span>
                <button
                  onClick={() => {
                    setAttachment("");
                    setFile(null);
                  }}
                  className="p-1 text-ink-faint hover:text-signal-red"
                  aria-label="Remove attachment"
                >
                  <IconClose className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-rule-strong px-4 py-6 cursor-pointer hover:border-bottle-200">
                <IconAttach className="w-5 h-5 text-ink-faint" />
                <span className="text-sm font-medium text-ink-soft">Attach vendor invoice</span>
                <span className="text-2xs text-ink-faint">PDF or image</span>
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (f.size > 10 * 1024 * 1024) {
                      setError("That file is over 10 MB. Attach a smaller PDF or image.");
                      return;
                    }
                    setError(null);
                    setAttachment(f.name);
                    setFile(f);
                  }}
                />
              </label>
            )}
            <p className="mt-2 text-2xs text-ink-faint">
              Stored privately with the bill. Only people in your business can open it. Up to 10 MB.
            </p>
          </Card>
        </div>

        <div className="lg:sticky lg:top-8 h-max">
          <Card title="Bill summary">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-soft">Taxable amount</dt>
                <dd className="tabular-nums">{inr(taxableNum)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-soft">GST @ {gstRate}%</dt>
                <dd className="tabular-nums">{inr(t.gst_amount)}</dd>
              </div>
              <div className="flex justify-between pt-2 border-t border-rule">
                <dt className="font-semibold text-ink">Total bill amount</dt>
                <dd className="text-lg font-bold tabular-nums text-ink">{inr(t.total_amount)}</dd>
              </div>
            </dl>

            {error && (
              <div className="mt-4 rounded-lg bg-signal-redsoft border border-signal-red/20 px-3 py-2 text-sm text-signal-red">
                {error}
              </div>
            )}

            <div className="mt-4 space-y-2">
              <button className="btn btn-primary w-full" onClick={save}>
                {existing ? "Save bill" : "Record bill"}
              </button>
              <button
                className="btn btn-secondary w-full"
                onClick={() => router.push(existing ? `/bills/${existing.id}` : "/bills")}
              >
                Cancel
              </button>
            </div>
          </Card>
        </div>
      </div>
      <Modal
        open={vendorModal}
        onClose={() => setVendorModal(false)}
        title="Add this vendor"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setVendorModal(false)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={addScannedVendor}>
              Add vendor
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Vendor name" required>
            <input className="input" value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} />
          </Field>
          <Field label="Mobile number" required hint="10 digits. It isn't printed on most bills, so please add it.">
            <input
              className="input"
              inputMode="numeric"
              value={vendorForm.mobile}
              onChange={(e) => {
                setVendorForm({ ...vendorForm, mobile: e.target.value });
                setVendorError(null);
              }}
            />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="GSTIN">
              <input className="input uppercase" value={vendorForm.gstin} onChange={(e) => setVendorForm({ ...vendorForm, gstin: e.target.value })} />
            </Field>
            <Field label="State" required>
              <Select value={vendorForm.state} onChange={(e) => setVendorForm({ ...vendorForm, state: e.target.value })}>
                {STATES.map((st) => (
                  <option key={st}>{st}</option>
                ))}
              </Select>
            </Field>
          </div>
          {vendorError && <p className="text-[0.8125rem] text-signal-red">{vendorError}</p>}
        </div>
      </Modal>
      {toastNode}
    </>
  );
}
