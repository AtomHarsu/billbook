"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { Wordmark } from "@/components/Logo";

const COPY = {
  pending: {
    title: "Your account is awaiting approval",
    body: "Thanks for signing up. A Nvoice administrator reviews every new business before it can start invoicing. You can close this page and sign in again later.",
  },
  rejected: {
    title: "Your sign-up was not approved",
    body: "The Nvoice administrator declined this business account.",
  },
  suspended: {
    title: "This account is suspended",
    body: "Access to this business has been paused by the Nvoice administrator.",
  },
} as const;

export default function PendingPage() {
  const { ready, gate, currentUser, recheckApproval, logout } = useStore();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (currentUser) router.replace("/dashboard");
    else if (!gate) router.replace("/login");
  }, [ready, currentUser, gate, router]);

  if (!ready || !gate) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-sm text-ink-faint">Loading…</div>
      </div>
    );
  }

  const copy = COPY[gate.approval_status as keyof typeof COPY] ?? COPY.pending;

  async function check() {
    setBusy(true);
    setMsg(null);
    const ok = await recheckApproval();
    setBusy(false);
    if (ok) router.replace("/dashboard");
    else setMsg("Still waiting. We'll let you in as soon as it is approved.");
  }

  async function signOut() {
    await logout();
    router.replace("/login");
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-md">
        <Wordmark className="h-9" />
        <h1 className="font-serif text-2xl mt-8 tracking-[-0.01em]">{copy.title}</h1>
        <p className="mt-1 text-sm text-ink-muted">{gate.business_name}</p>
        <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink-soft">{copy.body}</p>
        {gate.approval_note && (
          <p className="mt-4 rounded-lg bg-canvas border border-rule-soft px-3 py-2 text-sm text-ink-soft">
            Note from the administrator: {gate.approval_note}
          </p>
        )}
        {msg && <p className="mt-4 text-sm text-ink-muted">{msg}</p>}
        <div className="mt-6 flex gap-3">
          {gate.approval_status === "pending" && (
            <button className="btn btn-primary" onClick={() => void check()} disabled={busy}>
              {busy ? "Checking…" : "Check again"}
            </button>
          )}
          <button className="btn btn-secondary" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </div>
    </main>
  );
}
