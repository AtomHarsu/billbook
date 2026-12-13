"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { Field, PasswordInput, Select } from "@/components/ui";
import { STATES } from "@/lib/constants";

export default function RegisterPage() {
  const { register } = useStore();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const year = new Date().getMonth() + 1 >= 4 ? new Date().getFullYear() : new Date().getFullYear() - 1;

  const [form, setForm] = useState({
    business_name: "",
    owner_name: "",
    mobile: "",
    email: "",
    password: "",
    address: "",
    gstin: "",
    pan: "",
    state: "Gujarat",
    country: "India",
    fy_start: `${year}-04-01`,
    fy_end: `${year + 1}-03-31`,
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const step1Valid =
    form.business_name.trim().length > 1 &&
    form.owner_name.trim().length > 1 &&
    /^\d{10}$/.test(form.mobile.replace(/\D/g, "")) &&
    /\S+@\S+\.\S+/.test(form.email) &&
    form.password.length >= 8;

  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await register(form);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Could not create the account.");
      setStep(1);
      return;
    }
    router.push("/dashboard");
  }

  return (
    <div className="min-h-screen bg-canvas px-4 py-8 sm:py-12">
      <div className="max-w-xl mx-auto">
        <Link href="/login" className="flex items-center gap-2.5 mb-6">
          <div className="w-10 h-10 rounded-lg bg-bottle-700 text-white font-bold flex items-center justify-center">
            BB
          </div>
          <span className="text-lg font-bold text-ink">BillBook</span>
        </Link>

        <div className="sheet p-5 sm:p-7">
          <div className="flex items-center gap-2 mb-5">
            {[1, 2].map((n) => (
              <div key={n} className="flex items-center gap-2 flex-1">
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                    step >= n ? "bg-bottle-700 text-white" : "bg-rule text-ink-muted"
                  }`}
                >
                  {n}
                </span>
                <span className={`text-xs font-medium ${step >= n ? "text-ink" : "text-ink-faint"}`}>
                  {n === 1 ? "Account" : "Business profile"}
                </span>
                {n === 1 && <div className="flex-1 h-px bg-rule" />}
              </div>
            ))}
          </div>

          <h1 className="text-lg font-bold text-ink">
            {step === 1 ? "Create your business account" : "Tell us about your business"}
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            {step === 1
              ? "Your book is separate and private to your business."
              : "GSTIN and PAN are optional — you can add them later in Settings."}
          </p>

          {step === 1 && (
            <p className="mt-3 rounded-lg bg-bottle-50 border border-bottle-100 px-3 py-2 text-[0.8125rem] text-bottle-700">
              <strong>Free trial:</strong> create up to 25 invoices at no cost. No card needed. Anyone can register; there is
              no waiting for approval.
            </p>
          )}

          <form onSubmit={submit} className="mt-5 space-y-4">
            {step === 1 ? (
              <>
                <Field label="Business name" required>
                  <input className="input" value={form.business_name} onChange={set("business_name")} placeholder="e.g. Shree Balaji Traders" required />
                </Field>
                <Field label="Owner / contact person" required>
                  <input className="input" value={form.owner_name} onChange={set("owner_name")} placeholder="Full name" required />
                </Field>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Mobile number" required hint="10 digits">
                    <input className="input" inputMode="numeric" value={form.mobile} onChange={set("mobile")} placeholder="98240 12345" required />
                  </Field>
                  <Field label="Email address" required>
                    <input className="input" type="email" value={form.email} onChange={set("email")} placeholder="you@business.in" required />
                  </Field>
                </div>
                <Field label="Password" required hint="At least 8 characters">
                  <PasswordInput value={form.password} onChange={set("password")} required />
                </Field>

                {error && (
                  <div className="rounded-lg bg-signal-redsoft border border-signal-red/20 px-3 py-2 text-sm text-signal-red">
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-primary w-full"
                  disabled={!step1Valid}
                  onClick={() => setStep(2)}
                >
                  Continue
                </button>
              </>
            ) : (
              <>
                <Field label="Business address">
                  <input className="input" value={form.address} onChange={set("address")} placeholder="Shop / street / city" />
                </Field>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="State" required>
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
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="GSTIN" hint="Optional">
                    <input className="input uppercase" value={form.gstin} onChange={set("gstin")} placeholder="24AABCS1429B1Z5" />
                  </Field>
                  <Field label="PAN" hint="Optional">
                    <input className="input uppercase" value={form.pan} onChange={set("pan")} placeholder="AABCS1429B" />
                  </Field>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Financial year from">
                    <input className="input" type="date" value={form.fy_start} onChange={set("fy_start")} />
                  </Field>
                  <Field label="Financial year to">
                    <input className="input" type="date" value={form.fy_end} onChange={set("fy_end")} />
                  </Field>
                </div>
                {error && (
                  <div className="rounded-lg bg-signal-redsoft border border-signal-red/20 px-3 py-2 text-sm text-signal-red">
                    {error}
                  </div>
                )}
                <div className="flex flex-col-reverse sm:flex-row gap-2">
                  <button type="button" className="btn btn-secondary sm:w-auto" onClick={() => setStep(1)}>
                    Back
                  </button>
                  <button className="btn btn-primary flex-1" type="submit" disabled={busy}>
                    {busy ? "Creating your book…" : "Create business account"}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>

        <p className="text-center text-sm text-ink-muted mt-5">
          Already registered?{" "}
          <Link href="/login" className="text-bottle-700 font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
