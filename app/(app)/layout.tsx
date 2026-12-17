"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import Shell from "@/components/Shell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { ready, currentUser, gate } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (ready && !currentUser) router.replace(gate ? "/pending" : "/login");
  }, [ready, currentUser, gate, router]);

  if (!ready || !currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-sm text-ink-faint">Loading…</div>
      </div>
    );
  }

  return <Shell>{children}</Shell>;
}
