"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { REPORTS, buildReport, type ReportId } from "@/lib/reports";
import { fmtDate, inr, today } from "@/lib/format";
import { downloadCSV, printPage } from "@/lib/export";
import {
  Card,
  EmptyState,
  PageHeader,
  Select,
  Table,
  TableWrap,
  Td,
  Th,
} from "@/components/ui";
import { IconDownload, IconPrint, IconReport } from "@/components/icons";

const GROUPS = ["Sales", "Purchases", "Outstanding", "Payments", "Summary"] as const;

export default function ReportsPage() {
  const store = useStore();
  const search = useSearchParams();

  const initial = (search.get("r") as ReportId) ?? "sales-register";
  const [reportId, setReportId] = useState<ReportId>(
    REPORTS.some((r) => r.id === initial) ? initial : "sales-register"
  );
  const [from, setFrom] = useState(store.business.fy_start);
  const [to, setTo] = useState(today());
  const [partyId, setPartyId] = useState("");

  const meta = REPORTS.find((r) => r.id === reportId)!;

  useEffect(() => {
    setPartyId("");
  }, [reportId]);

  const result = useMemo(
    () =>
      buildReport(reportId, store, {
        from: meta.dateFilter ? from : undefined,
        to: meta.dateFilter ? to : undefined,
        partyId: partyId || undefined,
        asOf: today(),
      }),
    [reportId, store, from, to, partyId, meta.dateFilter]
  );

  const partyOptions =
    meta.needs === "customer"
      ? store.customers
      : meta.needs === "vendor"
      ? store.vendors
      : reportId === "payments-received" || reportId === "overdue-invoices"
      ? store.customers
      : reportId === "payments-made" || reportId === "upcoming-payments"
      ? store.vendors
      : [];

  function exportCSV() {
    downloadCSV(
      meta.id,
      result.columns.map((c) => c.label),
      result.rows.map((row) =>
        result.columns.map((c) => {
          const v = row[c.key];
          if (v === undefined || v === null) return "";
          return c.money ? Number(v).toFixed(2) : String(v);
        })
      )
    );
  }

  if (!store.allows("reports.view")) {
    return (
      <Card>
        <EmptyState
          title="You don't have permission to view reports"
          action={
            <Link href="/dashboard" className="btn btn-secondary">
              Back to dashboard
            </Link>
          }
        />
      </Card>
    );
  }

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={meta.description}
        actions={
          <>
            <button className="btn btn-secondary btn-sm sm:min-h-[44px] sm:text-sm" onClick={exportCSV} disabled={result.rows.length === 0}>
              <IconDownload className="w-4 h-4" />
              Excel / CSV
            </button>
            <button className="btn btn-secondary btn-sm sm:min-h-[44px] sm:text-sm" onClick={printPage} disabled={result.rows.length === 0}>
              <IconPrint className="w-4 h-4" />
              Print / PDF
            </button>
          </>
        }
      />

      <div className="grid lg:grid-cols-[210px,1fr] gap-6 items-start">
        <aside className="no-print lg:sticky lg:top-10">
          <div className="lg:hidden">
            <Select value={reportId} onChange={(e) => setReportId(e.target.value as ReportId)}>
              {GROUPS.map((g) => (
                <optgroup key={g} label={g}>
                  {REPORTS.filter((r) => r.group === g).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </div>
          <div className="hidden lg:block">
            {GROUPS.map((g) => (
              <div key={g} className="mb-2 last:mb-0">
                <p className="px-2 py-1 text-2xs text-ink-faint">{g}</p>
                {REPORTS.filter((r) => r.group === g).map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setReportId(r.id)}
                    className={`w-full text-left rounded px-2.5 py-1.5 text-[0.8125rem] transition-colors ${
                      reportId === r.id
                        ? "bg-bottle-50 text-bottle-700"
                        : "text-ink-soft hover:text-ink hover:bg-paper"
                    }`}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </aside>

        <div className="min-w-0">
          {/* filters */}
          <Card className="no-print mb-5">
            <div className="grid sm:grid-cols-3 gap-3">
              {meta.dateFilter ? (
                <>
                  <label className="block">
                    <span className="label">From date</span>
                    <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                  </label>
                  <label className="block">
                    <span className="label">To date</span>
                    <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                  </label>
                </>
              ) : (
                <div className="sm:col-span-2 flex items-end">
                  <p className="text-xs text-ink-muted">
                    This report always shows the position as on {fmtDate(today())}.
                  </p>
                </div>
              )}
              {partyOptions.length > 0 && (
                <label className="block">
                  <span className="label">
                    {meta.needs === "vendor" || reportId === "payments-made" || reportId === "upcoming-payments"
                      ? "Vendor"
                      : "Customer"}
                    {meta.needs ? " (required)" : " (optional)"}
                  </span>
                  <Select value={partyId} onChange={(e) => setPartyId(e.target.value)}>
                    <option value="">{meta.needs ? "Select…" : "All"}</option>
                    {partyOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
            </div>
            {meta.dateFilter && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Quick label="This FY" onClick={() => { setFrom(store.business.fy_start); setTo(today()); }} />
                <Quick label="This month" onClick={() => { const d = new Date(); setFrom(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`); setTo(today()); }} />
                <Quick
                  label="Last month"
                  onClick={() => {
                    const d = new Date();
                    const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
                    const last = new Date(d.getFullYear(), d.getMonth(), 0);
                    setFrom(`${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}-01`);
                    setTo(`${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`);
                  }}
                />
              </div>
            )}
          </Card>

          {/* the report itself — this is what prints */}
          <div className="hidden print:block mb-5">
            <h1 className="font-serif text-xl">{store.business.business_name}</h1>
            <p className="text-sm mt-1">{meta.name}</p>
            <p className="text-xs text-ink-soft">
              {meta.dateFilter ? `${fmtDate(from)} to ${fmtDate(to)}` : `As on ${fmtDate(today())}`}
            </p>
          </div>

          <Card className="print-plain" padded={false}>
            <div className="no-print px-5 pt-4 pb-3 flex items-baseline gap-2">
              <IconReport className="w-4 h-4 text-ink-faint self-center" />
              <span className="text-[0.9375rem] text-ink">{meta.name}</span>
              <span className="ml-auto text-xs text-ink-muted">
                {meta.dateFilter ? `${fmtDate(from)} – ${fmtDate(to)}` : `As on ${fmtDate(today())}`}
              </span>
            </div>

          {result.rows.length === 0 ? (
            <EmptyState
              title="Nothing to show"
              body={result.note ?? "No records match the selected filters."}
            />
          ) : (
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    {result.columns.map((c) => (
                      <Th key={c.key} right={c.align === "right"}>
                        {c.label}
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row, i) => (
                    <tr key={i} className="hover:bg-canvas">
                      {result.columns.map((c) => {
                        const v = row[c.key];
                        const href = c.href?.(row);
                        const text =
                          v === undefined || v === "" ? "—" : c.money ? inr(Number(v)) : String(v);
                        return (
                          <Td key={c.key} right={c.align === "right"} className="whitespace-nowrap">
                            {href ? (
                              <Link href={href} className="font-semibold text-bottle-700 hover:underline print:text-ink">
                                {text}
                              </Link>
                            ) : (
                              text
                            )}
                          </Td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
                {result.totals && (
                  <tfoot>
                    <tr className="bg-canvas font-semibold">
                      {result.columns.map((c) => {
                        const v = result.totals![c.key];
                        return (
                          <Td key={c.key} right={c.align === "right"} className="whitespace-nowrap">
                            {v === undefined ? "" : c.money ? inr(Number(v)) : String(v)}
                          </Td>
                        );
                      })}
                    </tr>
                  </tfoot>
                )}
              </Table>
            </TableWrap>
          )}

            {result.note && result.rows.length > 0 && (
              <p className="px-5 py-3 border-t border-rule-soft text-xs text-ink-muted">{result.note}</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function Quick({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-full border border-rule px-3 py-1 text-xs font-medium text-ink-soft hover:border-bottle-200 hover:text-bottle-700">
      {label}
    </button>
  );
}
