"use client";

import { useStore } from "@/lib/store";
import { IconWarning } from "./icons";

/**
 * Shows how much of the free-trial invoice allowance has been used.
 * Nothing at all for accounts without a limit.
 */
export default function TrialBanner({ className = "" }: { className?: string }) {
  const { invoiceQuota } = useStore();
  const { limit, used, remaining, reached } = invoiceQuota;
  if (limit === null) return null;

  const pct = limit === 0 ? 100 : Math.min(100, Math.round((used / limit) * 100));
  const tight = !reached && remaining !== null && remaining <= Math.max(3, Math.ceil(limit * 0.15));

  return (
    <div
      className={`no-print rounded-lg border px-4 py-3 ${
        reached
          ? "bg-signal-redsoft border-signal-red/25"
          : tight
          ? "bg-signal-ochresoft border-signal-ochre/25"
          : "bg-bottle-50 border-bottle-100"
      } ${className}`}
    >
      <div className="flex items-start gap-3">
        {(reached || tight) && (
          <IconWarning className={`w-4 h-4 mt-0.5 shrink-0 ${reached ? "text-signal-red" : "text-signal-ochre"}`} />
        )}
        <div className="min-w-0 flex-1">
          <p className={`text-[0.8125rem] ${reached ? "text-signal-red" : tight ? "text-signal-ochre" : "text-bottle-700"}`}>
            {reached ? (
              <>
                <strong>Free-trial limit reached.</strong> You have created all {limit} invoices included in your trial.
                Contact BillBook support to continue.
              </>
            ) : (
              <>
                <strong>Free trial:</strong> {used} of {limit} invoices used, {remaining} left.
              </>
            )}
          </p>
          <div className="mt-2 h-1 rounded-full bg-black/10 overflow-hidden">
            <div
              className={`h-full rounded-full ${reached ? "bg-signal-red" : tight ? "bg-signal-ochre" : "bg-bottle-600"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
