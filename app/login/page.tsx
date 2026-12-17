"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { Field, PasswordInput } from "@/components/ui";
import { Wordmark } from "@/components/Logo";

/* A ledger extract says what the product does faster than a feature list. */
const EXTRACT = [
  { name: "Siddhi Electricals", ref: "INV-0007", note: "33 days late", amount: "47,144", late: true },
  { name: "Krishna Enterprise", ref: "INV-0009", note: "3 days late", amount: "42,276", late: true },
  { name: "Sunrise Packaging", ref: "INV-0014", note: "due 31 Dec", amount: "65,844", late: false },
];

export default function LoginPage() {
  const { login, currentUser, ready, gate } = useStore();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && currentUser) router.replace("/dashboard");
    else if (ready && gate) router.replace("/pending");
  }, [ready, currentUser, gate, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await login(email, password);
    if (!res.ok) {
      setError(res.error ?? "Could not sign in.");
      setBusy(false);
      return;
    }
    router.push("/dashboard");
  }

  return (
    <div className="min-h-screen lg:flex">
      {/* ------------------------------ statement ------------------------------ */}
      <div className="lg:w-[52%] bg-bottle-900 text-white px-6 py-12 lg:px-16 lg:py-16 lg:flex lg:flex-col lg:justify-between">
        <div className="max-w-md mx-auto lg:mx-0 w-full">
          <span className="inline-block rounded-xl bg-white px-4 py-2.5"><Wordmark className="h-9" /></span>

          <h1 className="font-serif text-[2rem] lg:text-[2.75rem] leading-[1.08] mt-10 lg:mt-16 tracking-[-0.02em]">
            Know exactly who owes you, and since when.
          </h1>
          <p className="mt-4 text-bottle-100/70 text-[0.9375rem] leading-relaxed max-w-sm">
            GST invoices, vendor bills and every rupee of payment history, in one book you can
            open from your desk or your phone.
          </p>
        </div>

        {/* the thing itself, rather than a list of claims about it */}
        <div className="max-w-md mx-auto lg:mx-0 w-full mt-12 lg:mt-0">
          <p className="text-2xs text-bottle-200/50 pb-3">An example of your book</p>
          <div className="border-t border-white/10">
            {EXTRACT.map((row) => (
              <div key={row.ref} className="flex items-baseline gap-4 py-3 border-b border-white/10">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.8125rem] text-white/90 truncate">{row.name}</p>
                  <p className="text-2xs text-bottle-200/50 mt-0.5">
                    {row.ref} · <span className={row.late ? "text-signal-red/90" : ""}>{row.note}</span>
                  </p>
                </div>
                <p className="font-serif text-[0.9375rem] text-white shrink-0 tnum">
                  <span className="opacity-50">₹</span>
                  {row.amount}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* -------------------------------- form -------------------------------- */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 sm:px-8">
        <div className="w-full max-w-[22rem]">
          <h2 className="font-serif text-2xl text-ink">Sign in</h2>
          <p className="text-[0.8125rem] text-ink-muted mt-1.5">
            New to Nvoice?{" "}
            <Link href="/register" className="text-bottle-700 underline underline-offset-2 hover:no-underline">
              Open a business account
            </Link>
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <Field label="Email address" required>
              <input
                className="input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                }}
                placeholder="you@yourbusiness.in"
                required
              />
            </Field>
            <Field label="Password" required>
              <PasswordInput
                className="input"
               
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                placeholder="••••••••"
                required
              />
            </Field>

            {error && (
              <p className="text-[0.8125rem] text-signal-red border-l-2 border-signal-red/40 pl-3">{error}</p>
            )}

            <button className="btn btn-primary w-full" type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="mt-9 pt-6 border-t border-rule text-xs text-ink-muted leading-relaxed">
            Added by your admin?{" "}
            <Link href="/join" className="text-bottle-700 underline underline-offset-2 hover:no-underline">
              Set your password
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
