/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
import type { Business } from "@/lib/types";
import { bankLines, upiQr } from "@/lib/payInfo";

/** "Pay to" block for an invoice: bank details and a UPI scan-to-pay code. */
export default function PayTo({ business, amount, invoiceNo }: { business: Business; amount: number; invoiceNo: string }) {
  const lines = bankLines(business);
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void upiQr(business, amount, invoiceNo).then((u) => live && setQr(u));
    return () => {
      live = false;
    };
  }, [business, amount, invoiceNo]);
  if (!lines.length) return null;
  return (
    <div className="flex items-start gap-4">
      <div>
        <p className="text-2xs text-ink-faint mb-1">Pay to</p>
        <dl className="text-xs text-ink-soft space-y-0.5">
          {lines.map((l) => (
            <div key={l.label} className="flex gap-2">
              <dt className="text-ink-faint w-20 shrink-0">{l.label}</dt>
              <dd className="text-ink break-all">{l.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {qr && (
        <div className="shrink-0 text-center">
          <img src={qr} alt="Scan to pay by UPI" className="w-24 h-24" />
          <p className="text-2xs text-ink-faint mt-0.5">Scan to pay</p>
        </div>
      )}
    </div>
  );
}
