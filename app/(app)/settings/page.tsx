"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { STATES } from "@/lib/constants";
import { explain, uploadLogo, uploadSignature } from "@/lib/supabase/queries";
import { ROLE_DESC, ROLE_LABEL } from "@/lib/permissions";
import { fmtDateTime, initials } from "@/lib/format";
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Pill,
  Select,
  Table,
  TableWrap,
  Tabs,
  Td,
  Th,
  PasswordInput,
  Toggle,
  useToast,
} from "@/components/ui";
import { IconCheck, IconPlus, IconWarning } from "@/components/icons";
import type { Role, User } from "@/lib/types";

type Tab = "business" | "invoicing" | "users" | "reminders" | "security" | "audit";

export default function SettingsPage() {
  const store = useStore();
  const search = useSearchParams();
  const { toast, toastNode } = useToast();
  const initial = (search.get("tab") as Tab) ?? "business";
  const [tab, setTab] = useState<Tab>(initial);

  const tabs: { id: Tab; label: string }[] = [
    { id: "business", label: "Business profile" },
    { id: "invoicing", label: "Invoicing" },
    { id: "users", label: "Users & roles" },
    { id: "reminders", label: "Reminders" },
    { id: "security", label: "Security & data" },
    { id: "audit", label: "Audit trail" },
  ];

  return (
    <>
      <PageHeader title="Settings" subtitle={store.business.business_name} />
      <div className="mb-6">
        <Tabs<Tab> tabs={tabs} active={tab} onChange={setTab} />
      </div>

      <div className="max-w-3xl">
      {tab === "business" && <BusinessTab />}
      {tab === "invoicing" && <InvoicingTab />}
      {tab === "users" && <UsersTab />}
      {tab === "reminders" && <RemindersTab />}
      {tab === "security" && <SecurityTab />}
      {tab === "audit" && <AuditTab />}
      </div>
      {toastNode}
    </>
  );
}

/* ---------------------------- business profile ---------------------------- */

function BusinessTab() {
  const store = useStore();
  const { toast, toastNode } = useToast();
  const b = store.business;
  const editable = store.allows("settings.business");

  const [form, setForm] = useState({ ...b });
  const [saved, setSaved] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [sigBusy, setSigBusy] = useState(false);
  const [sigError, setSigError] = useState<string | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <>
      <Card title="Business details">
        {!editable && (
          <div className="mb-4 rounded-lg bg-canvas border border-rule px-3 py-2 text-xs text-ink-soft">
            Only an admin can change the business profile.
          </div>
        )}
        <fieldset disabled={!editable} className="space-y-4 disabled:opacity-70">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Business name" required>
              <input className="input" value={form.business_name} onChange={set("business_name")} />
            </Field>
            <Field label="Owner / contact person" required>
              <input className="input" value={form.owner_name} onChange={set("owner_name")} />
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Mobile number" required>
              <input className="input" value={form.mobile} onChange={set("mobile")} inputMode="numeric" />
            </Field>
            <Field label="Email address">
              <input className="input" type="email" value={form.email ?? ""} onChange={set("email")} />
            </Field>
          </div>
          <Field label="Business address">
            <textarea className="input py-2 min-h-[72px]" value={form.address ?? ""} onChange={set("address")} />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="GSTIN" hint="Printed on every invoice">
              <input className="input uppercase" value={form.gstin ?? ""} onChange={set("gstin")} />
            </Field>
            <Field label="PAN">
              <input className="input uppercase" value={form.pan ?? ""} onChange={set("pan")} />
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="State" required hint="Decides CGST+SGST vs IGST on invoices">
              <Select value={form.state} onChange={set("state")}>
                {STATES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label="Country">
              <input className="input" value={form.country} onChange={set("country")} />
            </Field>
          </div>
          <div className="pt-2">
            <p className="text-sm font-medium text-ink">Bank and UPI details</p>
            <p className="text-xs text-ink-muted mt-0.5">
              Printed on every invoice so customers know where to pay. Leave blank to print nothing. A UPI ID also adds a
              scan-to-pay QR code.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Account holder name">
              <input className="input" value={form.bank_account_holder ?? ""} onChange={set("bank_account_holder")} />
            </Field>
            <Field label="Bank name">
              <input className="input" value={form.bank_name ?? ""} onChange={set("bank_name")} />
            </Field>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Account number">
              <input className="input" inputMode="numeric" value={form.bank_account_no ?? ""} onChange={set("bank_account_no")} />
            </Field>
            <Field label="IFSC code">
              <input className="input uppercase" value={form.bank_ifsc ?? ""} onChange={set("bank_ifsc")} />
            </Field>
            <Field label="Branch">
              <input className="input" value={form.bank_branch ?? ""} onChange={set("bank_branch")} />
            </Field>
          </div>
          <Field label="UPI ID" hint="For example name@okbank. Adds a QR code to invoices.">
            <input className="input lowercase" value={form.upi_id ?? ""} onChange={set("upi_id")} />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Financial year from">
              <input className="input" type="date" value={form.fy_start} onChange={set("fy_start")} />
            </Field>
            <Field label="Financial year to">
              <input className="input" type="date" value={form.fy_end} onChange={set("fy_end")} />
            </Field>
          </div>
          <Field label="Business logo" hint="PNG or JPG, up to 2 MB. Printed on invoices.">
            <div className="flex items-center gap-3">
              {form.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.logo_url} alt="Business logo" className="w-12 h-12 rounded-lg object-contain border border-rule bg-white" />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-bottle-700 text-white font-bold flex items-center justify-center">
                  {initials(form.business_name || "BB")}
                </div>
              )}
              <label className={`btn btn-secondary btn-sm cursor-pointer ${logoBusy || !editable ? "opacity-50 pointer-events-none" : ""}`}>
                {logoBusy ? "Uploading…" : form.logo_url ? "Replace logo" : "Upload logo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  disabled={logoBusy || !editable}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    if (f.size > 2 * 1024 * 1024) return setLogoError("That image is over 2 MB.");
                    setLogoBusy(true);
                    setLogoError(null);
                    try {
                      const url = await uploadLogo(store.business.id, f);
                      setForm((cur) => ({ ...cur, logo_url: url }));
                      store.updateBusiness({ logo_url: url });
                    } catch (err) {
                      setLogoError(explain(err));
                    }
                    setLogoBusy(false);
                  }}
                />
              </label>
            </div>
            {logoError && <p className="text-[0.8125rem] text-signal-red mt-2">{logoError}</p>}
          </Field>

          <Field
            label="Digital signature"
            hint="PNG or JPG of the authorised signatory's signature, up to 1 MB. A transparent PNG looks best. It prints automatically on every invoice and invoice PDF."
          >
            <div className="flex items-center gap-3 flex-wrap">
              <div className="w-40 h-16 rounded-lg border border-dashed border-rule-strong bg-white flex items-center justify-center overflow-hidden">
                {form.signature_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.signature_url} alt="Signature" className="max-w-full max-h-full object-contain" />
                ) : (
                  <span className="text-2xs text-ink-faint">No signature yet</span>
                )}
              </div>
              <label className={`btn btn-secondary btn-sm cursor-pointer ${sigBusy || !editable ? "opacity-50 pointer-events-none" : ""}`}>
                {sigBusy ? "Uploading…" : form.signature_url ? "Replace signature" : "Upload signature"}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  disabled={sigBusy || !editable}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    if (f.size > 1024 * 1024) return setSigError("That image is over 1 MB.");
                    setSigBusy(true);
                    setSigError(null);
                    try {
                      const url = await uploadSignature(store.business.id, f);
                      setForm((cur) => ({ ...cur, signature_url: url }));
                      store.updateBusiness({ signature_url: url });
                      toast("Signature saved. It now prints on invoices.");
                    } catch (err) {
                      setSigError(explain(err));
                    }
                    setSigBusy(false);
                  }}
                />
              </label>
              {form.signature_url && editable && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setForm((cur) => ({ ...cur, signature_url: null }));
                    store.updateBusiness({ signature_url: null });
                    toast("Signature removed");
                  }}
                >
                  Remove
                </button>
              )}
            </div>
            {sigError && <p className="text-[0.8125rem] text-signal-red mt-2">{sigError}</p>}
          </Field>

          <div className="flex items-center gap-3 pt-2">
            <button
              className="btn btn-primary"
              onClick={() => {
                store.updateBusiness(form);
                setSaved(true);
                toast("Business profile saved");
                setTimeout(() => setSaved(false), 2500);
              }}
            >
              Save changes
            </button>
            {saved && (
              <span className="inline-flex items-center gap-1 text-sm text-signal-green">
                <IconCheck className="w-4 h-4" /> Saved
              </span>
            )}
          </div>
        </fieldset>
      </Card>
      {toastNode}
    </>
  );
}

/* -------------------------------- invoicing -------------------------------- */

function InvoicingTab() {
  const store = useStore();
  const { toast, toastNode } = useToast();
  const b = store.business;
  const editable = store.allows("settings.business");
  const [form, setForm] = useState({
    invoice_prefix: b.invoice_prefix,
    next_invoice_no: b.next_invoice_no,
    receipt_prefix: b.receipt_prefix,
    next_receipt_no: b.next_receipt_no,
    voucher_prefix: b.voucher_prefix,
    next_voucher_no: b.next_voucher_no,
    default_terms: b.default_terms ?? "",
    default_notes: b.default_notes ?? "",
  });

  const preview = (prefix: string, n: number) => `${prefix}-${String(n).padStart(4, "0")}`;

  return (
    <>
      <Card title="Numbering">
        <fieldset disabled={!editable} className="space-y-4 disabled:opacity-70">
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Invoice prefix">
              <input
                className="input uppercase"
                value={form.invoice_prefix}
                onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value.toUpperCase() })}
              />
            </Field>
            <Field label="Next invoice number">
              <input
                className="input"
                type="number"
                min={1}
                value={form.next_invoice_no}
                onChange={(e) => setForm({ ...form, next_invoice_no: Number(e.target.value) || 1 })}
              />
            </Field>
            <Field label="Preview">
              <div className="input flex items-center bg-canvas font-mono text-sm">
                {preview(form.invoice_prefix, form.next_invoice_no)}
              </div>
            </Field>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Receipt prefix">
              <input
                className="input uppercase"
                value={form.receipt_prefix}
                onChange={(e) => setForm({ ...form, receipt_prefix: e.target.value.toUpperCase() })}
              />
            </Field>
            <Field label="Next receipt number">
              <input
                className="input"
                type="number"
                min={1}
                value={form.next_receipt_no}
                onChange={(e) => setForm({ ...form, next_receipt_no: Number(e.target.value) || 1 })}
              />
            </Field>
            <Field label="Preview">
              <div className="input flex items-center bg-canvas font-mono text-sm">
                {preview(form.receipt_prefix, form.next_receipt_no)}
              </div>
            </Field>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Payment voucher prefix">
              <input
                className="input uppercase"
                value={form.voucher_prefix}
                onChange={(e) => setForm({ ...form, voucher_prefix: e.target.value.toUpperCase() })}
              />
            </Field>
            <Field label="Next voucher number">
              <input
                className="input"
                type="number"
                min={1}
                value={form.next_voucher_no}
                onChange={(e) => setForm({ ...form, next_voucher_no: Number(e.target.value) || 1 })}
              />
            </Field>
            <Field label="Preview">
              <div className="input flex items-center bg-canvas font-mono text-sm">
                {preview(form.voucher_prefix, form.next_voucher_no)}
              </div>
            </Field>
          </div>
        </fieldset>
      </Card>

      <Card className="mt-5" title="Invoice defaults">
        <fieldset disabled={!editable} className="space-y-4 disabled:opacity-70">
          <Field label="Default terms and conditions" hint="Pre-filled on every new invoice">
            <textarea
              className="input py-2 min-h-[110px]"
              value={form.default_terms}
              onChange={(e) => setForm({ ...form, default_terms: e.target.value })}
            />
          </Field>
          <Field label="Default note">
            <textarea
              className="input py-2 min-h-[64px]"
              value={form.default_notes}
              onChange={(e) => setForm({ ...form, default_notes: e.target.value })}
            />
          </Field>
          <button
            className="btn btn-primary"
            onClick={() => {
              store.updateBusiness(form);
              toast("Invoicing settings saved");
            }}
          >
            Save changes
          </button>
        </fieldset>
      </Card>
      {toastNode}
    </>
  );
}

/* ------------------------------ users & roles ------------------------------ */

function UsersTab() {
  const store = useStore();
  const { toast, toastNode } = useToast();
  const editable = store.allows("settings.users");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<User | null>(null);
  const [form, setForm] = useState({ name: "", email: "", mobile: "", role: "staff" as Role });
  const [formError, setFormError] = useState<string | null>(null);
  const activeAdmins = store.users.filter((u) => u.active && u.role === "admin");
  /** The only admin can't be demoted or deactivated; the database refuses it too. */
  const isOnlyAdmin = (u: User | null) => Boolean(u && u.active && u.role === "admin" && activeAdmins.length === 1);

  function startAdd() {
    setEditing(null);
    setFormError(null);
    setForm({ name: "", email: "", mobile: "", role: "staff" });
    setOpen(true);
  }
  function startEdit(u: User) {
    setEditing(u);
    setFormError(null);
    setForm({ name: u.name, email: u.email, mobile: u.mobile ?? "", role: u.role });
    setOpen(true);
  }

  const valid = form.name.trim().length > 1 && /\S+@\S+\.\S+/.test(form.email);

  return (
    <>
      <Card
        title={`Users (${store.users.filter((u) => u.active).length} active)`}
        action={
          editable ? (
            <button className="btn btn-primary btn-sm" onClick={startAdd}>
              <IconPlus className="w-4 h-4" />
              Add user
            </button>
          ) : undefined
        }
        padded={false}
      >
        <TableWrap>
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Email</Th>
                <Th>Mobile</Th>
                <Th>Role</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {store.users.map((u) => (
                <tr key={u.id} className="hover:bg-canvas">
                  <Td>
                    <span className="font-medium text-ink">{u.name}</span>
                    {u.id === store.currentUser?.id && <span className="ml-2"><Pill tone="brand">You</Pill></span>}
                    {!u.active && <span className="ml-2"><Pill>Deactivated</Pill></span>}
                  </Td>
                  <Td className="text-ink-soft">{u.email}</Td>
                  <Td className="text-ink-soft">{u.mobile ?? "—"}</Td>
                  <Td>
                    <Pill tone={u.role === "admin" ? "brand" : "slate"}>{ROLE_LABEL[u.role]}</Pill>
                  </Td>
                  <Td right>
                    {editable && (
                      <span className="flex justify-end gap-2">
                        <button className="btn btn-secondary btn-sm" onClick={() => startEdit(u)}>
                          Edit
                        </button>
                        {u.active && u.id !== store.currentUser?.id && !isOnlyAdmin(u) && (
                          <button className="btn btn-danger btn-sm" onClick={() => setConfirmRemove(u)}>
                            Deactivate
                          </button>
                        )}
                      </span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      </Card>

      <Card className="mt-5" title="What each role can do">
        <ul className="space-y-3">
          {(["admin", "accountant", "staff", "viewer"] as Role[]).map((r) => (
            <li key={r} className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
              <span className="shrink-0 w-32">
                <Pill tone={r === "admin" ? "brand" : "slate"}>{ROLE_LABEL[r]}</Pill>
              </span>
              <span className="text-sm text-ink-soft">{ROLE_DESC[r]}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.name}` : "Add a user"}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              disabled={!valid}
              onClick={() => {
                const res = store.saveUser({
                  id: editing?.id,
                  name: form.name.trim(),
                  email: form.email.trim(),
                  mobile: form.mobile.trim() || undefined,
                  role: form.role,
                  active: editing?.active ?? true,
                });
                if (!res.ok) {
                  setFormError(res.error ?? "Could not save this user.");
                  return;
                }
                setOpen(false);
                toast(editing ? "User updated" : "User added");
              }}
            >
              {editing ? "Save changes" : "Add user"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Full name" required>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Email address" required hint="They will sign in with this">
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
          <Field label="Mobile number">
            <input
              className="input"
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              inputMode="numeric"
            />
          </Field>
          <Field
            label="Role"
            required
            hint={
              isOnlyAdmin(editing)
                ? "This is the only admin, so the role is locked. Make another person an admin first."
                : editing?.id === store.currentUser?.id && editing?.role === "admin"
                ? "You are changing your own role. You will lose access to settings and users unless another admin restores it."
                : ROLE_DESC[form.role]
            }
          >
            <Select
              value={form.role}
              disabled={isOnlyAdmin(editing)}
              onChange={(e) => {
                setForm({ ...form, role: e.target.value as Role });
                setFormError(null);
              }}
            >
              {(["admin", "accountant", "staff", "viewer"] as Role[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </Field>
          {formError && <p className="text-[0.8125rem] text-signal-red">{formError}</p>}
          <p className="text-2xs text-ink-faint">
            Share the sign-in address with them. They choose "Set your password" on the sign-in page, using this
            email, to join your business.
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmRemove)}
        title="Deactivate this user?"
        body={`${confirmRemove?.name ?? "This user"} will lose access immediately. Their entries stay in the records and audit trail.`}
        confirmLabel="Deactivate"
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => {
          if (confirmRemove) {
            const res = store.removeUser(confirmRemove.id);
            toast(res.ok ? "User deactivated" : res.error ?? "Could not deactivate this user");
          }
          setConfirmRemove(null);
        }}
      />
      {toastNode}
    </>
  );
}

/* ------------------------------- reminders ------------------------------- */

const BEFORE_OPTIONS = [1, 3, 5, 7, 15];
const AFTER_OPTIONS = [1, 3, 7, 15, 30];

function RemindersTab() {
  const store = useStore();
  const { toast, toastNode } = useToast();
  const r = store.reminders;
  const editable = store.allows("reminders.manage");

  function toggleDay(list: number[], day: number, key: "days_before" | "days_after") {
    const next = list.includes(day) ? list.filter((d) => d !== day) : [...list, day].sort((a, b) => a - b);
    store.updateReminders({ [key]: next });
  }

  return (
    <>
      <Card title="When to remind">
        <fieldset disabled={!editable} className="space-y-5 disabled:opacity-70">
          <div>
            <p className="text-sm font-medium text-ink">Before the due date</p>
            <p className="text-xs text-ink-muted mt-0.5 mb-2">A gentle nudge while the payment is still upcoming.</p>
            <div className="flex flex-wrap gap-2">
              {BEFORE_OPTIONS.map((d) => (
                <DayChip
                  key={d}
                  label={`${d} day${d > 1 ? "s" : ""}`}
                  active={r.days_before.includes(d)}
                  onClick={() => toggleDay(r.days_before, d, "days_before")}
                />
              ))}
            </div>
          </div>

          <div className="border-t border-rule-soft pt-1">
            <Toggle
              checked={r.on_due_date}
              onChange={(v) => store.updateReminders({ on_due_date: v })}
              label="On the due date"
              hint="Remind the customer the day the payment falls due."
            />
          </div>

          <div className="border-t border-rule-soft pt-4">
            <p className="text-sm font-medium text-ink">After the due date</p>
            <p className="text-xs text-ink-muted mt-0.5 mb-2">
              Follow-ups once the payment is late. Anything beyond the longest interval keeps appearing daily.
            </p>
            <div className="flex flex-wrap gap-2">
              {AFTER_OPTIONS.map((d) => (
                <DayChip
                  key={d}
                  label={`${d} day${d > 1 ? "s" : ""}`}
                  active={r.days_after.includes(d)}
                  onClick={() => toggleDay(r.days_after, d, "days_after")}
                />
              ))}
            </div>
          </div>
        </fieldset>
      </Card>

      <Card className="mt-5" title="Channels">
        <fieldset disabled={!editable} className="disabled:opacity-70">
          <Toggle
            checked={r.channel_in_app}
            onChange={(v) => store.updateReminders({ channel_in_app: v })}
            label="In-app notifications"
            hint="Reminder badge and the Reminders screen."
          />
          <Toggle
            checked={r.channel_email}
            onChange={(v) => store.updateReminders({ channel_email: v })}
            label="Email"
            hint="Needs an email service on the backend to send automatically."
          />
          <Toggle
            checked={r.channel_push}
            onChange={(v) => store.updateReminders({ channel_push: v })}
            label="Mobile push"
            hint="Needs the mobile app and a push service."
          />
          <Toggle
            checked={r.channel_whatsapp}
            onChange={(v) => store.updateReminders({ channel_whatsapp: v })}
            label="WhatsApp"
            hint="Manual sharing works today; automatic sending needs the WhatsApp Business API."
          />
        </fieldset>
        <div className="mt-4 rounded-lg bg-signal-ochresoft border border-signal-ochre/20 px-3 py-2.5 flex gap-2 text-xs text-signal-ochre">
          <IconWarning className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Reminders are generated and shown now. Automatic sending starts once the backend scheduler and the
            email / push / WhatsApp services are connected.
          </span>
        </div>
      </Card>

      <Card className="mt-5" title="Per-party control">
        <p className="text-sm text-ink-soft">
          Reminders can be turned off for a single customer or vendor from their own record — open the party,
          choose Edit, and switch off Payment reminders.
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <Pill>
            {store.customers.filter((c) => !c.reminders_enabled).length} customers muted
          </Pill>
          <Pill>{store.vendors.filter((v) => !v.reminders_enabled).length} vendors muted</Pill>
        </div>
      </Card>
      {toastNode}
    </>
  );
}

function DayChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
        active
          ? "border-bottle-700 bg-bottle-50 text-bottle-700"
          : "border-rule text-ink-soft hover:border-rule-strong"
      }`}
    >
      {label}
    </button>
  );
}

/* ----------------------------- security & data ----------------------------- */

function SecurityTab() {
  const store = useStore();
  const { toast, toastNode } = useToast();
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const items = [
    { label: "Email and password sign-in", state: "Passwords are hashed by Supabase Auth and never stored by Nvoice" },
    { label: "Separate book per business", state: "Row Level Security on every table: one business can never read another's data" },
    { label: "Role-based permissions", state: "Enforced in the app and in the database, so a viewer cannot write even through the API" },
    { label: "Audit trail of important changes", state: "See the Audit tab" },
    { label: "Deleting financial records is admin-only", state: "Staff and accountants can only cancel; only an admin can permanently delete a record, and it is written to the audit trail" },
    { label: "Private file storage", state: "Bill attachments open only through short-lived links for your own business" },
    { label: "Secure communication", state: "All traffic to Supabase and this site uses HTTPS" },
  ];

  async function submitPassword() {
    if (pw.length < 8) return setPwError("Use at least 8 characters.");
    if (pw !== pw2) return setPwError("The two passwords don't match.");
    setPwBusy(true);
    const res = await store.changePassword(pw);
    setPwBusy(false);
    if (!res.ok) return setPwError(res.error ?? "Could not change the password.");
    setPwOpen(false);
    setPw("");
    setPw2("");
    toast("Password changed");
  }

  return (
    <>
      <Card title="How your data is protected">
        <ul className="divide-y divide-rule-soft">
          {items.map((i) => (
            <li key={i.label} className="flex items-start gap-3 py-2.5">
              <span className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 bg-bottle-100 text-signal-green">
                <IconCheck className="w-3.5 h-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">{i.label}</span>
                <span className="block text-xs text-ink-muted">{i.state}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="mt-5" title="Session">
        <p className="text-sm text-ink-soft">
          You are signed in as <strong>{store.currentUser?.name}</strong> ({ROLE_LABEL[store.role]}).
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn btn-secondary btn-sm" onClick={() => setPwOpen(true)}>
            Change password
          </button>
        </div>
      </Card>

      <Modal
        open={pwOpen}
        title="Change password"
        onClose={() => setPwOpen(false)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setPwOpen(false)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={submitPassword} disabled={pwBusy}>
              {pwBusy ? "Saving…" : "Save password"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="New password" required hint="At least 8 characters">
            <PasswordInput
              className="input"
             
              autoComplete="new-password"
              value={pw}
              onChange={(e) => {
                setPw(e.target.value);
                setPwError(null);
              }}
            />
          </Field>
          <Field label="Repeat new password" required>
            <PasswordInput
              className="input"
             
              autoComplete="new-password"
              value={pw2}
              onChange={(e) => {
                setPw2(e.target.value);
                setPwError(null);
              }}
            />
          </Field>
          {pwError && <p className="text-[0.8125rem] text-signal-red">{pwError}</p>}
        </div>
      </Modal>
      {toastNode}
    </>
  );
}

/* ------------------------------- audit trail ------------------------------- */

function AuditTab() {
  const store = useStore();
  const entries = useMemo(() => store.audit, [store.audit]);

  return (
    <Card title={`Audit trail (${entries.length})`} padded={false}>
      {entries.length === 0 ? (
        <EmptyState title="No activity recorded yet" body="Invoices, payments and settings changes appear here." />
      ) : (
        <ul className="divide-y divide-rule-soft">
          {entries.map((e) => (
            <li key={e.id} className="px-4 py-3">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-sm font-medium text-ink">{e.action}</span>
                <span className="text-sm font-semibold text-bottle-700">{e.entity}</span>
                <span className="ml-auto text-2xs text-ink-faint">{fmtDateTime(e.at)}</span>
              </div>
              <div className="text-xs text-ink-muted mt-0.5">
                {e.user_name}
                {e.detail ? ` · ${e.detail}` : ""}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="px-4 py-3 border-t border-rule-soft text-xs text-ink-muted">
        The trail keeps the most recent 200 actions in this build; the backend will keep the full history.
      </p>
    </Card>
  );
}
