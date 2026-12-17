"use client";

import RowActions from "@/components/RowActions";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { unallocatedAmount } from "@/lib/calc";
import { fmtDate, inr, inrShort } from "@/lib/format";
import { downloadCSV } from "@/lib/export";
import {
  Card,
  EmptyState,
  Money,
  PageHeader,
  Pill,
  SearchInput,
  Select,
  StatStrip,
  Table,
  TableWrap,
  Tabs,
  Td,
  Th,
} from "@/components/ui";
import { IconChevron, IconDownload, IconPlus } from "@/components/icons";
import type { PaymentMode } from "@/lib/types";

type Tab = "in" | "out";

export default function PaymentsPage() {
  const store = useStore();
  const search = useSearchParams();
  const [tab, setTab] = useState<Tab>(search.get("tab") === "out" ? "out" : "in");
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<PaymentMode | "all">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const isIn = tab === "in";

  const rows = useMemo(
    () =>
      store.payments
        .filter((p) => p.direction === tab)
        .map((p) => ({
          payment: p,
          party: isIn
            ? store.customers.find((c) => c.id === p.party_id)
            : store.vendors.find((v) => v.id === p.party_id),
          against: p.allocations
            .map((a) =>
              isIn
                ? store.invoices.find((i) => i.id === a.target_id)?.invoice_no
                : store.bills.find((b) => b.id === a.target_id)?.vendor_invoice_no
            )
            .filter(Boolean) as string[],
          unallocated: unallocatedAmount(p),
        }))
        .sort((a, b) =>
          a.payment.payment_date === b.payment.payment_date
            ? a.payment.voucher_no < b.payment.voucher_no
              ? 1
              : -1
            : a.payment.payment_date < b.payment.payment_date
            ? 1
            : -1
        ),
    [store.payments, store.customers, store.vendors, store.invoices, store.bills, tab, isIn]
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (mode !== "all" && r.payment.mode !== mode) return false;
      if (from && r.payment.payment_date < from) return false;
      if (to && r.payment.payment_date > to) return false;
      if (!term) return true;
      return [
        r.payment.voucher_no,
        r.party?.name,
        r.payment.reference,
        r.payment.remarks,
        ...r.against,
        String(r.payment.amount),
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term));
    });
  }, [rows, q, mode, from, to]);

  const counts = useMemo(
    () => ({
      in: store.payments.filter((p) => p.direction === "in").length,
      out: store.payments.filter((p) => p.direction === "out").length,
    }),
    [store.payments]
  );

  const totals = useMemo(
    () => ({
      total: filtered.reduce((s, r) => s + r.payment.amount, 0),
      advance: filtered.reduce((s, r) => s + r.unallocated, 0),
      count: filtered.length,
    }),
    [filtered]
  );

  function exportCSV() {
    downloadCSV(
      isIn ? "payments-received" : "payments-made",
      ["Voucher", "Date", isIn ? "Customer" : "Vendor", "Mode", "Reference", "Against", "Amount", "Unallocated", "Remarks"],
      filtered.map((r) => [
        r.payment.voucher_no, r.payment.payment_date, r.party?.name ?? "", r.payment.mode,
        r.payment.reference ?? "", r.against.join(" | "), r.payment.amount.toFixed(2),
        r.unallocated.toFixed(2), r.payment.remarks ?? "",
      ])
    );
  }

  const hasFilters = Boolean(q || from || to || mode !== "all");

  return (
    <>
      <PageHeader
        title="Payments"
        subtitle="Every rupee in and out, with what it settled"
        actions={
          <>
            <button className="btn btn-secondary btn-sm sm:min-h-[44px] sm:text-sm" onClick={exportCSV}>
              <IconDownload className="w-4 h-4" />
              Export
            </button>
            {store.allows("payment.record") && (
              <Link
                href={`/payments/new?direction=${tab}`}
                className="btn btn-primary btn-sm sm:min-h-[44px] sm:text-sm"
              >
                <IconPlus className="w-4 h-4" />
                {isIn ? "Record receipt" : "Record payment"}
              </Link>
            )}
          </>
        }
      />

      <div className="mb-5">
        <Tabs<Tab>
          tabs={[
            { id: "in", label: "Received from customers", count: counts.in },
            { id: "out", label: "Paid to vendors", count: counts.out },
          ]}
          active={tab}
          onChange={(t) => {
            setTab(t);
            setQ("");
          }}
        />
      </div>

      <StatStrip
        className="mb-5"
        items={[
          { label: "Entries shown", value: String(totals.count) },
          {
            label: isIn ? "Total received" : "Total paid",
            value: inrShort(totals.total),
            tone: isIn ? "good" : "default",
          },
          { label: "Held on account", value: inrShort(totals.advance), hint: "Not yet allocated" },
          { label: "Average entry", value: inrShort(totals.count ? totals.total / totals.count : 0) },
        ]}
      />

      <div className="space-y-3 mb-4">
        <SearchInput value={q} onChange={setQ} placeholder="Search voucher, party, reference…" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Select value={mode} onChange={(e) => setMode(e.target.value as PaymentMode | "all")} className="col-span-2">
            <option value="all">All payment modes</option>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="bank">Bank transfer</option>
            <option value="cheque">Cheque</option>
            <option value="other">Other</option>
          </Select>
          <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        </div>
        {hasFilters && (
          <button
            className="text-xs font-semibold text-bottle-700 hover:underline"
            onClick={() => {
              setQ("");
              setMode("all");
              setFrom("");
              setTo("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            title={hasFilters ? "No payments match" : isIn ? "No receipts recorded yet" : "No vendor payments yet"}
            body={hasFilters ? "Try a different filter or date range." : undefined}
            action={
              store.allows("payment.record") && !hasFilters ? (
                <Link href={`/payments/new?direction=${tab}`} className="btn btn-primary">
                  <IconPlus className="w-4 h-4" /> {isIn ? "Record receipt" : "Record payment"}
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          <div className="lg:hidden space-y-3">
            {filtered.map((r) => (
              <Link
                key={r.payment.id}
                href={`/payments/${r.payment.id}`}
                className="sheet p-4 active:bg-canvas block"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink">{r.payment.voucher_no}</div>
                    <div className="text-sm text-ink-soft truncate">{r.party?.name ?? "—"}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-bold tabular-nums ${isIn ? "text-signal-green" : "text-ink"}`}>
                      {isIn ? "+" : "−"}
                      {inr(r.payment.amount)}
                    </div>
                    <div className="text-2xs text-ink-faint capitalize">{r.payment.mode}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2.5 text-2xs text-ink-muted flex-wrap">
                  <span>{fmtDate(r.payment.payment_date)}</span>
                  {r.against.length > 0 ? (
                    <span className="truncate">· {r.against.join(", ")}</span>
                  ) : (
                    <Pill tone="green">Advance</Pill>
                  )}
                  <IconChevron className="w-4 h-4 text-ink-faint ml-auto" />
                </div>
              </Link>
            ))}
          </div>

          <Card className="hidden lg:block" padded={false}>
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>{isIn ? "Receipt" : "Voucher"}</Th>
                    <Th>Date</Th>
                    <Th>{isIn ? "Customer" : "Vendor"}</Th>
                    <Th>Mode</Th>
                    <Th>Reference</Th>
                    <Th>Against</Th>
                    <Th right>Amount</Th>
                    <Th right>Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.payment.id} className="hover:bg-canvas">
                      <Td>
                        <Link href={`/payments/${r.payment.id}`} className="font-semibold text-bottle-700 hover:underline">
                          {r.payment.voucher_no}
                        </Link>
                      </Td>
                      <Td className="text-ink-soft whitespace-nowrap">{fmtDate(r.payment.payment_date)}</Td>
                      <Td className="max-w-[180px] truncate">
                        {r.party ? (
                          <Link
                            href={`/${isIn ? "customers" : "vendors"}/${r.party.id}`}
                            className="hover:underline"
                          >
                            {r.party.name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </Td>
                      <Td className="text-xs text-ink-soft capitalize">{r.payment.mode}</Td>
                      <Td className="text-xs text-ink-soft max-w-[160px] truncate">{r.payment.reference ?? "—"}</Td>
                      <Td className="text-xs text-ink-soft max-w-[180px]">
                        {r.against.length === 0 ? (
                          <Pill tone="green">Advance</Pill>
                        ) : (
                          <span className="truncate block">{r.against.join(", ")}</span>
                        )}
                        {r.unallocated > 0.01 && r.against.length > 0 && (
                          <span className="text-signal-green">+{inr(r.unallocated)} advance</span>
                        )}
                      </Td>
                      <Td right>
                        <Money value={r.payment.amount} bold tone={isIn ? "good" : undefined} />
                      </Td>
                      <Td right>
                        <RowActions kind="payment" id={r.payment.id} name={r.payment.voucher_no} editHref={`/payments/new?edit=${r.payment.id}`} canEdit={store.allows("payment.record")} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-canvas font-semibold">
                    <Td colSpan={6}>Total ({totals.count})</Td>
                    <Td right><Money value={totals.total} bold /></Td>
                    <Td />
                  </tr>
                </tfoot>
              </Table>
            </TableWrap>
          </Card>
        </>
      )}
    </>
  );
}
