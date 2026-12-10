"use client";

import { useEffect, useState } from "react";
import { Field, Modal, Select, Toggle } from "./ui";
import { PAYMENT_TERMS, STATES } from "@/lib/constants";
import type { Customer, Vendor } from "@/lib/types";

export interface PartyDraft {
  id?: string;
  name: string;
  contact_person: string;
  mobile: string;
  email: string;
  address: string;
  gstin: string;
  state: string;
  opening_balance: number;
  payment_terms_days: number;
  bank_details: string;
  reminders_enabled: boolean;
}

const EMPTY: PartyDraft = {
  name: "",
  contact_person: "",
  mobile: "",
  email: "",
  address: "",
  gstin: "",
  state: "Gujarat",
  opening_balance: 0,
  payment_terms_days: 30,
  bank_details: "",
  reminders_enabled: true,
};

export function toDraft(p: Customer | Vendor | null, defaultState: string): PartyDraft {
  if (!p) return { ...EMPTY, state: defaultState };
  const isCustomer = "billing_address" in p;
  return {
    id: p.id,
    name: p.name,
    contact_person: p.contact_person ?? "",
    mobile: p.mobile,
    email: p.email ?? "",
    address: (isCustomer ? (p as Customer).billing_address : (p as Vendor).address) ?? "",
    gstin: p.gstin ?? "",
    state: p.state,
    opening_balance: p.opening_balance,
    payment_terms_days: p.payment_terms_days,
    bank_details: (p as Vendor).bank_details ?? "",
    reminders_enabled: p.reminders_enabled,
  };
}

export default function PartyForm({
  open,
  kind,
  initial,
  businessState,
  onClose,
  onSave,
}: {
  open: boolean;
  kind: "customer" | "vendor";
  initial: PartyDraft;
  businessState: string;
  onClose: () => void;
  onSave: (draft: PartyDraft) => void;
}) {
  const [form, setForm] = useState<PartyDraft>(initial);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(initial);
      setTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const isCustomer = kind === "customer";
  const nameError = touched && form.name.trim().length < 2 ? "Enter a name" : undefined;
  const mobileError =
    touched && !/^\d{10}$/.test(form.mobile.replace(/\D/g, "")) ? "Enter a 10-digit mobile number" : undefined;
  const valid = !nameError && !mobileError && form.name.trim().length > 1;

  const set = <K extends keyof PartyDraft>(k: K, v: PartyDraft[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  function submit() {
    setTouched(true);
    if (!valid) return;
    onSave({ ...form, name: form.name.trim() });
  }

  const interState = form.state !== businessState;

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={`${form.id ? "Edit" : "Add"} ${isCustomer ? "customer" : "vendor"}`}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={submit}>
            {form.id ? "Save changes" : `Add ${isCustomer ? "customer" : "vendor"}`}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={isCustomer ? "Customer name" : "Vendor name"} required error={nameError}>
            <input
              className="input"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder={isCustomer ? "e.g. Krishna Enterprise" : "e.g. Metro Steel Supply"}
              autoFocus
            />
          </Field>
          <Field label="Contact person">
            <input
              className="input"
              value={form.contact_person}
              onChange={(e) => set("contact_person", e.target.value)}
              placeholder="Full name"
            />
          </Field>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Mobile number" required error={mobileError}>
            <input
              className="input"
              inputMode="numeric"
              value={form.mobile}
              onChange={(e) => set("mobile", e.target.value)}
              placeholder="98250 11111"
            />
          </Field>
          <Field label="Email ID" hint="Optional — used for email reminders">
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              placeholder="accounts@company.in"
            />
          </Field>
        </div>

        <Field label={isCustomer ? "Billing address" : "Address"}>
          <textarea
            className="input py-2 min-h-[72px]"
            value={form.address}
            onChange={(e) => set("address", e.target.value)}
            placeholder="Street, city, PIN"
          />
        </Field>

        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="GSTIN" hint="Optional">
            <input
              className="input uppercase"
              value={form.gstin}
              onChange={(e) => set("gstin", e.target.value.toUpperCase())}
              placeholder="24AACCK5512L1ZP"
            />
          </Field>
          <Field
            label="State"
            required
            hint={
              isCustomer
                ? interState
                  ? "Different state — invoices will use IGST"
                  : "Same state — invoices will use CGST + SGST"
                : undefined
            }
          >
            <Select value={form.state} onChange={(e) => set("state", e.target.value)}>
              {STATES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <Field
            label="Opening balance"
            hint={isCustomer ? "Amount already due from this customer" : "Amount already payable to this vendor"}
          >
            <input
              className="input"
              type="number"
              min={0}
              step="0.01"
              value={form.opening_balance || ""}
              onChange={(e) => set("opening_balance", Number(e.target.value) || 0)}
              placeholder="0.00"
            />
          </Field>
          <Field label="Payment terms" hint="Used to calculate due dates and reminders">
            <Select
              value={String(form.payment_terms_days)}
              onChange={(e) => set("payment_terms_days", Number(e.target.value))}
            >
              {PAYMENT_TERMS.map((d) => (
                <option key={d} value={d}>
                  {d === 0 ? "Immediate / on receipt" : `${d} days`}
                </option>
              ))}
              {!PAYMENT_TERMS.includes(form.payment_terms_days) && (
                <option value={form.payment_terms_days}>{form.payment_terms_days} days (custom)</option>
              )}
            </Select>
          </Field>
        </div>

        {!isCustomer && (
          <Field label="Bank details" hint="Optional — shown when recording a payment">
            <textarea
              className="input py-2 min-h-[64px]"
              value={form.bank_details}
              onChange={(e) => set("bank_details", e.target.value)}
              placeholder="Bank name • A/c number • IFSC"
            />
          </Field>
        )}

        <div className="border-t border-rule-soft pt-1">
          <Toggle
            checked={form.reminders_enabled}
            onChange={(v) => set("reminders_enabled", v)}
            label="Payment reminders"
            hint={
              isCustomer
                ? "Include this customer in automatic receivable reminders."
                : "Include this vendor in upcoming payable notifications."
            }
          />
        </div>
      </div>
    </Modal>
  );
}
