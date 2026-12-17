"use client";

import { Wordmark } from "@/components/Logo";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { Field, PasswordInput } from "@/components/ui";

/** For teammates an admin has already added: choose a password and join. */
export default function JoinPage() {
  const { joinTeam } = useStore();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    setBusy(true);
    setError(null);
    const res = await joinTeam(email, password);
    if (!res.ok) {
      setError(res.error ?? "Could not join.");
      setBusy(false);
      return;
    }
    router.push("/dashboard");
  }

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-[22rem]">
        <Wordmark className="h-9" />
        <h1 className="font-serif text-2xl text-ink mt-8">Join your team</h1>
        <p className="text-[0.8125rem] text-ink-muted mt-1.5">
          Use the email address your admin added, and choose a password.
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
          <Field label="Choose a password" required hint="At least 8 characters">
            <PasswordInput
              className="input"
             
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              required
            />
          </Field>
          {error && <p className="text-[0.8125rem] text-signal-red border-l-2 border-signal-red/40 pl-3">{error}</p>}
          <button className="btn btn-primary w-full" type="submit" disabled={busy}>
            {busy ? "Joining…" : "Join business"}
          </button>
        </form>

        <p className="text-xs text-ink-muted mt-8">
          Already have a password?{" "}
          <Link href="/login" className="text-bottle-700 underline underline-offset-2 hover:no-underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
