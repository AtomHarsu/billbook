"use client";

import RowActions from "@/components/RowActions";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { invoiceStatus, paidAgainst } from "@/lib/calc";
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
  StatusBadge,
  Table,
  TableWrap,
  Td,
  Th,
} from "@/components/ui";
import { IconChevron, IconDownload, IconPlus } from "@/components/icons";
import TrialBanner from "@/components/TrialBanner";
import type { InvoiceStatus } from "@/lib/types";

const STATUS_FILTERS: { id: InvoiceStatus | "all" | "open"; label: string }[] = [
  { id: "all", label: "All invoices" },
  { id: "open", label: "Open (unpaid)" },
  { id: "draft", label: "Draft" },
  { id: "sent", label: "Sent" },
  { id: "partially_paid", label: "Partly paid" },
  { id: "paid", label: "Paid" },
  { id: "overdue", label: "Overdue" },
  { id: "cancelled", label: "Cancelled" },
];

export default function InvoicesPage() {
  const store = useStore();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<InvoiceStatus | "all" | "open">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const rows = useMemo(
    () =>
      store.invoices
        .map((inv) => {
          const paid = paidAgainst(inv.id, store.payments);
          const live = inv.status !== "draft" && inv.status !== "cancelled";
          return {
            inv,
            customer: store.customers.find((c) => c.id === inv.customer_id),
            paid,
            balance: live ? inv.grand_total - paid : 0,
            status: invoiceStatus(inv, store.payments),
          };
        })
        .sort((a, b) =>
          a.inv.invoice_date === b.inv.invoice_date
            ? a.inv.invoice_no < b.inv.invoice_no
              ? 1
              : -1
            : a.inv.invoice_date < b.inv.invoice_date
            ? 1
            : -1
        ),
    [store.invoices, store.payments, store.customers]
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (status === "open") {
        if (r.balance <= 0.01) return false;
      } else if (status !== "all" && r.status !== status) return false;
      if (from && r.inv.invoice_date < from) return false;
      if (to && r.inv.invoice_date > to) return false;
      if (!term) return true;
      return [r.inv.invoice_no, r.customer?.name, r.customer?.mobile, String(r.inv.grand_total)]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term));
    });
  }, [rows, q, status, from, to]);

  const totals = useMemo(
    () => ({
      amount: filtered.reduce((s, r) => s + (r.status === "cancelled" ? 0 : r.inv.grand_total), 0),
      received: filtered.reduce((s, r) => s + r.paid, 0),
      balance: filtered.reduce((s, r) => s + r.balance, 0),
      count: filtered.length,
    }),
    [filtered]
  );

  function exportCSV() {
    downloadCSV(
      "sales-invoices",
      ["Invoice no", "Date", "Due date", "Customer", "GSTIN", "Taxable", "CGST", "SGST", "IGST", "Round off", "Total", "Received", "Balance", "Status"],
      filtered.map((r) => [
        r.inv.invoice_no, r.inv.invoice_date, r.inv.due_date, r.customer?.name ?? "",
        r.customer?.gstin ?? "", r.inv.taxable_amount.toFixed(2), r.inv.cgst.toFixed(2),
        r.inv.sgst.toFixed(2), r.inv.igst.toFixed(2), r.inv.round_off.toFixed(2),
        r.inv.grand_total.toFixed(2), r.paid.toFixed(2), r.balance.toFixed(2), r.status,
      ])
    );
  }

  const hasFilters = Boolean(q || from || to || status !== "all");

  return (
    <>
      <PageHeader
        title="Sales invoices"
        subtitle={`${rows.length} invoices · ${inr(rows.reduce((s, r) => s + r.balance, 0))} outstanding`}
        actions={
          <>
            <button className="btn btn-secondary btn-sm sm:min-h-[44px] sm:text-sm" onClick={exportCSV}>
              <IconDownload className="w-4 h-4" />
              Export
            </button>
            {store.allows("invoice.create") && (
              <Link href="/invoices/new" className="btn btn-primary btn-sm sm:min-h-[44px] sm:text-sm">
                <IconPlus className="w-4 h-4" />
                New invoice
              </Link>
            )}
          </>
        }
      />

      <TrialBanner className="mb-5" />

      <StatStrip
        className="mb-5"
        items={[
          { label: "Invoices shown", value: String(totals.count) },
          { label: "Invoiced value", value: inrShort(totals.amount) },
          { label: "Received", value: inrShort(totals.received), tone: "good" },
          { label: "Balance due", value: inrShort(totals.balance), tone: "brand" },
        ]}
      />

      <div className="space-y-3 mb-4">
        <SearchInput value={q} onChange={setQ} placeholder="Search invoice no, customer, amount…" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as InvoiceStatus | "all" | "open")}
            className="col-span-2 sm:col-span-2"
          >
            {STATUS_FILTERS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </Select>
          <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        </div>
        {hasFilters && (
          <button
            className="text-xs font-semibold text-bottle-700 hover:underline"
            onClick={() => {
              setQ("");
              setStatus("all");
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
            title={hasFilters ? "No invoices match" : "No invoices yet"}
            body={hasFilters ? "Try widening the date range or status." : "Create your first GST invoice."}
            action={
              store.allows("invoice.create") && !hasFilters ? (
                <Link href="/invoices/new" className="btn btn-primary">
                  <IconPlus className="w-4 h-4" /> New invoice
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          {/* mobile cards */}
          <div className="lg:hidden space-y-3">
            {filtered.map((r) => (
              <Link key={r.inv.id} href={`/invoices/${r.inv.id}`} className="sheet p-4 active:bg-canvas block">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink">{r.inv.invoice_no}</div>
                    <div className="text-sm text-ink-soft truncate">{r.customer?.name ?? "—"}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold tabular-nums text-ink">{inr(r.inv.grand_total)}</div>
                    <StatusBadge status={r.status} />
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2.5 text-2xs text-ink-muted">
                  <span>{fmtDate(r.inv.invoice_date)}</span>
                  <span>·</span>
                  <span>due {fmtDate(r.inv.due_date)}</span>
                  {r.balance > 0.01 && r.paid > 0 && <Pill tone="amber">{inr(r.balance)} left</Pill>}
                  <IconChevron className="w-4 h-4 text-ink-faint ml-auto" />
                </div>
              </Link>
            ))}
          </div>

          {/* desktop table */}
          <Card className="hidden lg:block" padded={false}>
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Invoice</Th>
                    <Th>Customer</Th>
                    <Th>Date</Th>
                    <Th>Due date</Th>
                    <Th right>Amount</Th>
                    <Th right>Received</Th>
                    <Th right>Balance</Th>
                    <Th>Status</Th>
                    <Th right>Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.inv.id} className="hover:bg-canvas">
                      <Td className="whitespace-nowrap">
                        <Link href={`/invoices/${r.inv.id}`} className="font-semibold text-bottle-700 hover:underline">
                          {r.inv.invoice_no}
                        </Link>
                      </Td>
                      <Td className="max-w-[180px] truncate">
                        {r.customer ? (
                          <Link href={`/customers/${r.customer.id}`} className="hover:underline">
                            {r.customer.name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </Td>
                      <Td className="text-ink-soft whitespace-nowrap">{fmtDate(r.inv.invoice_date)}</Td>
                      <Td className="text-ink-soft whitespace-nowrap">{fmtDate(r.inv.due_date)}</Td>
                      <Td right><Money value={r.inv.grand_total} /></Td>
                      <Td right><Money value={r.paid} tone="good" dash /></Td>
                      <Td right><Money value={r.balance} bold dash /></Td>
                      <Td><StatusBadge status={r.status} /></Td>
                      <Td right>
                        <RowActions kind="invoice" id={r.inv.id} name={r.inv.invoice_no} editHref={`/invoices/${r.inv.id}/edit`} canEdit={store.allows("invoice.edit") && r.status !== "cancelled"} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-canvas font-semibold">
                    <Td colSpan={4}>Total ({totals.count})</Td>
                    <Td right><Money value={totals.amount} bold /></Td>
                    <Td right><Money value={totals.received} bold /></Td>
                    <Td right><Money value={totals.balance} bold /></Td>
                    <Td />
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
