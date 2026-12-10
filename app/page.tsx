"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";

export default function Home() {
  const { ready, currentUser } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    router.replace(currentUser ? "/dashboard" : "/login");
  }, [ready, currentUser, router]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-sm text-ink-faint">Loading BillBook…</div>
    </div>
  );
}
