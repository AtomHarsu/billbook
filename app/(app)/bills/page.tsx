"use client";

import RowActions from "@/components/RowActions";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { billStatus, paidAgainst } from "@/lib/calc";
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
import { IconAttach, IconChevron, IconDownload, IconPlus } from "@/components/icons";
import type { BillStatus } from "@/lib/types";

export default function BillsPage() {
  const store = useStore();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<BillStatus | "all" | "open">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const rows = useMemo(
    () =>
      store.bills
        .map((bill) => {
          const paid = paidAgainst(bill.id, store.payments);
          const st = billStatus(bill, store.payments);
          return {
            bill,
            vendor: store.vendors.find((v) => v.id === bill.vendor_id),
            paid,
            balance: st === "cancelled" ? 0 : bill.total_amount - paid,
            status: st,
          };
        })
        .sort((a, b) => (a.bill.bill_date < b.bill.bill_date ? 1 : -1)),
    [store.bills, store.payments, store.vendors]
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (status === "open") {
        if (r.balance <= 0.01) return false;
      } else if (status !== "all" && r.status !== status) return false;
      if (from && r.bill.bill_date < from) return false;
      if (to && r.bill.bill_date > to) return false;
      if (!term) return true;
      return [r.bill.vendor_invoice_no, r.vendor?.name, r.bill.description, String(r.bill.total_amount)]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term));
    });
  }, [rows, q, status, from, to]);

  const totals = useMemo(
    () => ({
      count: filtered.length,
      amount: filtered.reduce((s, r) => s + (r.status === "cancelled" ? 0 : r.bill.total_amount), 0),
      paid: filtered.reduce((s, r) => s + r.paid, 0),
      balance: filtered.reduce((s, r) => s + r.balance, 0),
    }),
    [filtered]
  );

  function exportCSV() {
    downloadCSV(
      "purchase-bills",
      ["Bill no", "Bill date", "Due date", "Vendor", "GSTIN", "Description", "Taxable", "GST rate", "GST", "Total", "Paid", "Balance", "Status"],
      filtered.map((r) => [
        r.bill.vendor_invoice_no, r.bill.bill_date, r.bill.due_date, r.vendor?.name ?? "",
        r.vendor?.gstin ?? "", r.bill.description ?? "", r.bill.taxable_amount.toFixed(2),
        `${r.bill.gst_rate}%`, r.bill.gst_amount.toFixed(2), r.bill.total_amount.toFixed(2),
        r.paid.toFixed(2), r.balance.toFixed(2), r.status,
      ])
    );
  }

  const hasFilters = Boolean(q || from || to || status !== "all");

  return (
    <>
      <PageHeader
        title="Purchase bills"
        subtitle={`${rows.length} bills · ${inr(rows.reduce((s, r) => s + r.balance, 0))} payable`}
        actions={
          <>
            <button className="btn btn-secondary btn-sm sm:min-h-[44px] sm:text-sm" onClick={exportCSV}>
              <IconDownload className="w-4 h-4" />
              Export
            </button>
            {store.allows("bill.manage") && (
              <Link href="/bills/new" className="btn btn-primary btn-sm sm:min-h-[44px] sm:text-sm">
                <IconPlus className="w-4 h-4" />
                Record bill
              </Link>
            )}
          </>
        }
      />

      <StatStrip
        className="mb-5"
        items={[
          { label: "Bills shown", value: String(totals.count) },
          { label: "Billed value", value: inrShort(totals.amount) },
          { label: "Paid", value: inrShort(totals.paid) },
          { label: "Balance payable", value: inrShort(totals.balance), tone: "warn" },
        ]}
      />

      <div className="space-y-3 mb-4">
        <SearchInput value={q} onChange={setQ} placeholder="Search bill no, vendor, description…" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as BillStatus | "all" | "open")}
            className="col-span-2"
          >
            <option value="all">All bills</option>
            <option value="open">Open (unpaid)</option>
            <option value="unpaid">Unpaid</option>
            <option value="partially_paid">Partly paid</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
            <option value="cancelled">Cancelled</option>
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
            title={hasFilters ? "No bills match" : "No purchase bills yet"}
            body={hasFilters ? "Try widening the date range or status." : "Record a vendor bill to start tracking payables."}
            action={
              store.allows("bill.manage") && !hasFilters ? (
                <Link href="/bills/new" className="btn btn-primary">
                  <IconPlus className="w-4 h-4" /> Record bill
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          <div className="lg:hidden space-y-3">
            {filtered.map((r) => (
              <Link key={r.bill.id} href={`/bills/${r.bill.id}`} className="sheet p-4 active:bg-canvas block">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink truncate">{r.bill.vendor_invoice_no}</div>
                    <div className="text-sm text-ink-soft truncate">{r.vendor?.name ?? "—"}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold tabular-nums text-ink">{inr(r.bill.total_amount)}</div>
                    <StatusBadge status={r.status} />
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2.5 text-2xs text-ink-muted">
                  <span>{fmtDate(r.bill.bill_date)}</span>
                  <span>·</span>
                  <span>due {fmtDate(r.bill.due_date)}</span>
                  {r.balance > 0.01 && r.paid > 0 && <Pill tone="amber">{inr(r.balance)} left</Pill>}
                  {r.bill.attachment_name && <IconAttach className="w-3.5 h-3.5 text-ink-faint" />}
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
                    <Th>Bill no.</Th>
                    <Th>Vendor</Th>
                    <Th>Date</Th>
                    <Th>Due date</Th>
                    <Th right>Amount</Th>
                    <Th right>Paid</Th>
                    <Th right>Balance</Th>
                    <Th>Status</Th>
                    <Th right>Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.bill.id} className="hover:bg-canvas">
                      <Td className="whitespace-nowrap">
                        <Link href={`/bills/${r.bill.id}`} className="font-semibold text-bottle-700 hover:underline">
                          {r.bill.vendor_invoice_no}
                        </Link>
                        {r.bill.attachment_name && (
                          <IconAttach className="w-3.5 h-3.5 text-ink-faint inline ml-1.5 align-text-bottom" />
                        )}
                      </Td>
                      <Td className="max-w-[180px] truncate">
                        {r.vendor ? (
                          <Link href={`/vendors/${r.vendor.id}`} className="hover:underline">
                            {r.vendor.name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </Td>
                      <Td className="text-ink-soft whitespace-nowrap">{fmtDate(r.bill.bill_date)}</Td>
                      <Td className="text-ink-soft whitespace-nowrap">{fmtDate(r.bill.due_date)}</Td>
                      <Td right><Money value={r.bill.total_amount} /></Td>
                      <Td right><Money value={r.paid} tone="good" dash /></Td>
                      <Td right><Money value={r.balance} bold dash /></Td>
                      <Td><StatusBadge status={r.status} /></Td>
                      <Td right>
                        <RowActions kind="bill" id={r.bill.id} name={r.bill.vendor_invoice_no} editHref={`/bills/${r.bill.id}/edit`} canEdit={store.allows("bill.manage") && r.status !== "cancelled"} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-canvas font-semibold">
                    <Td colSpan={4}>Total ({totals.count})</Td>
                    <Td right><Money value={totals.amount} bold /></Td>
                    <Td right><Money value={totals.paid} bold /></Td>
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
