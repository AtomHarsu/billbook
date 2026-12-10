"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { dashboardStats, monthlySeries, openBills, openInvoices } from "@/lib/selectors";
import { fmtDate, fmtDateShort, inr, inrShort, monthLabel } from "@/lib/format";
import { BarPair, Card, EmptyState, Money, Pill, StatusBadge, Table, TableWrap, Td, Th } from "@/components/ui";
import { IconArrowLeft, IconPlus, IconWallet } from "@/components/icons";

export default function DashboardPage() {
  const store = useStore();
  const { business, allows } = store;

  const stats = useMemo(() => dashboardStats(store), [store]);
  const series = useMemo(() => monthlySeries(store, 6), [store]);
  const receivables = useMemo(() => openInvoices(store), [store]);
  const payables = useMemo(() => openBills(store), [store]);

  const recentInvoices = useMemo(
    () => [...store.invoices].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 5),
    [store.invoices]
  );

  const chase = useMemo(
    () =>
      [
        ...receivables.map((r) => ({
          kind: "in" as const,
          name: r.customerName,
          no: r.invoice.invoice_no,
          due: r.invoice.due_date,
          amount: r.balance,
          daysOverdue: r.daysOverdue,
          href: `/invoices/${r.invoice.id}`,
        })),
        ...payables.map((b) => ({
          kind: "out" as const,
          name: b.vendorName,
          no: b.bill.vendor_invoice_no,
          due: b.bill.due_date,
          amount: b.balance,
          daysOverdue: b.daysOverdue,
          href: `/bills/${b.bill.id}`,
        })),
      ]
        .sort((a, b) => (a.due < b.due ? -1 : 1))
        .slice(0, 7),
    [receivables, payables]
  );

  // The receivables bar is a true decomposition of what has been invoiced:
  // money already in, money not yet due, money late.
  const notYetDue = Math.max(0, stats.receivables - stats.overdueReceivables);
  const barTotal = Math.max(1, stats.paymentsReceived + notYetDue + stats.overdueReceivables);
  const pct = (n: number) => `${(n / barTotal) * 100}%`;

  const thisMonth = series[series.length - 1];

  return (
    <>
      {/* ------------------------------ masthead ------------------------------ */}
      <div className="no-print flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-7">
        <div>
          <h1 className="display text-[1.75rem] sm:text-[2.125rem] leading-[1.05] text-ink">
            {business.business_name}
          </h1>
          <p className="text-[0.8125rem] text-ink-muted mt-1.5">
            Financial year {business.fy_start.slice(0, 4)}–{business.fy_end.slice(2, 4)}, as on {fmtDate(todayISO())}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {allows("payment.record") && (
            <Link href="/payments/new?direction=in" className="btn btn-secondary btn-sm sm:min-h-[42px] sm:text-[0.8125rem]">
              <IconWallet className="w-4 h-4" />
              Record a receipt
            </Link>
          )}
          {allows("invoice.create") && (
            <Link href="/invoices/new" className="btn btn-primary btn-sm sm:min-h-[42px] sm:text-[0.8125rem]">
              <IconPlus className="w-4 h-4" />
              New invoice
            </Link>
          )}
        </div>
      </div>

      {/* ------------------------------ the book ------------------------------ */}
      <section className="sheet overflow-hidden">
        <div className="grid lg:grid-cols-[1.35fr,1fr]">
          {/* owed to you — the one figure the day turns on */}
          <div className="p-6 sm:p-8 lg:border-r border-rule flex flex-col">
            <div>
              <p className="text-[0.8125rem] text-ink-muted">Owed to you</p>
              <p className="display text-[2.75rem] sm:text-[3.75rem] leading-[0.95] mt-2 text-ink">
                <span className="rupee">₹</span>
                {inr(stats.receivables, { decimals: false }).slice(1)}
              </p>

              {stats.overdueReceivables > 0 ? (
                <p className="mt-3.5 text-sm text-ink-soft">
                  <span className="text-signal-red">{inr(stats.overdueReceivables, { decimals: false })} is late</span>{" "}
                  across {stats.overdueInvoiceCount}{" "}
                  {stats.overdueInvoiceCount === 1 ? "invoice" : "invoices"}.{" "}
                  <Link href="/reminders" className="text-bottle-700 underline underline-offset-2 hover:no-underline">
                    Chase it
                  </Link>
                </p>
              ) : (
                <p className="mt-3.5 text-sm text-signal-green">Nothing is overdue.</p>
              )}
            </div>

            {/* every rupee invoiced this year, and where it stands today */}
            <div className="mt-8 lg:mt-auto lg:pt-10">
              <p className="text-xs text-ink-muted mb-2.5">
                Of {inr(stats.totalSales, { decimals: false })} invoiced this year
              </p>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-rule-soft">
                <span className="bg-signal-green" style={{ width: pct(stats.paymentsReceived) }} />
                <span className="bg-bottle-200" style={{ width: pct(notYetDue) }} />
                <span className="bg-signal-red" style={{ width: pct(stats.overdueReceivables) }} />
              </div>
              <dl className="mt-3.5 flex flex-wrap gap-x-7 gap-y-2 text-xs">
                <Legend swatch="bg-signal-green" label="Collected" value={inrShort(stats.paymentsReceived)} />
                <Legend swatch="bg-bottle-200" label="Not due yet" value={inrShort(notYetDue)} />
                <Legend swatch="bg-signal-red" label="Overdue" value={inrShort(stats.overdueReceivables)} />
              </dl>
            </div>
          </div>

          {/* the other side of the book */}
          <div className="p-6 sm:p-8 border-t lg:border-t-0 border-rule bg-canvas/40">
            <p className="text-[0.8125rem] text-ink-muted">You owe</p>
            <p className="display text-[2rem] sm:text-[2.25rem] leading-none mt-2 text-signal-ochre">
              <span className="rupee">₹</span>
              {inr(stats.payables, { decimals: false }).slice(1)}
            </p>
            <p className="mt-2.5 text-[0.8125rem] text-ink-muted">
              {stats.overduePayables > 0 ? (
                <>
                  <span className="text-signal-red">{inr(stats.overduePayables, { decimals: false })} past due</span> to{" "}
                  {stats.overdueBillCount} {stats.overdueBillCount === 1 ? "vendor bill" : "vendor bills"}
                </>
              ) : (
                `Across ${payables.length} open ${payables.length === 1 ? "bill" : "bills"}`
              )}
            </p>

            <div className="mt-7 pt-5 border-t border-rule space-y-3">
              <KeyValue label="Invoiced this year" value={inr(stats.totalSales)} sub={`${stats.invoiceCount} invoices`} />
              <KeyValue label="Purchased this year" value={inr(stats.totalPurchases)} sub={`${stats.billCount} bills`} />
              <KeyValue label="Paid to vendors" value={inr(stats.paymentsMade)} />
              {stats.advancesFromCustomers > 0 && (
                <KeyValue
                  label="Advances held"
                  value={inr(stats.advancesFromCustomers)}
                  sub="Not yet put against an invoice"
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------- chase list + trend ------------------------- */}
      <div className="mt-6 grid lg:grid-cols-[1fr,1.1fr] gap-6 items-start">
        <section className="sheet">
          <header className="flex items-baseline justify-between gap-3 px-5 pt-4 pb-3">
            <h2 className="text-[0.9375rem] font-medium text-ink">Due next</h2>
            <Link href="/reminders" className="text-xs text-bottle-700 hover:underline underline-offset-2">
              All reminders
            </Link>
          </header>
          {chase.length === 0 ? (
            <EmptyState title="The book is clear" body="Every invoice and bill is settled." />
          ) : (
            <ul className="divide-y divide-rule-soft border-t border-rule">
              {chase.map((u) => (
                <li key={`${u.kind}-${u.no}`}>
                  <Link href={u.href} className="flex items-baseline gap-3 px-5 py-3 hover:bg-canvas/60">
                    <span
                      className={`w-1 h-1 rounded-full shrink-0 translate-y-[-2px] ${
                        u.daysOverdue > 0 ? "bg-signal-red" : u.kind === "in" ? "bg-bottle-200" : "bg-signal-ochre"
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-ink truncate">{u.name}</span>
                      <span className="block text-2xs text-ink-faint mt-0.5">
                        {u.no} · {u.kind === "in" ? "to collect" : "to pay"} ·{" "}
                        {u.daysOverdue > 0 ? (
                          <span className="text-signal-red">{u.daysOverdue} days late</span>
                        ) : (
                          `due ${fmtDateShort(u.due)}`
                        )}
                      </span>
                    </span>
                    <span className="text-sm shrink-0 tnum">
                      <Money value={u.amount} tone={u.daysOverdue > 0 ? "bad" : undefined} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="sheet">
          <header className="flex items-baseline justify-between gap-3 px-5 pt-4 pb-3">
            <h2 className="text-[0.9375rem] font-medium text-ink">Sales against purchases</h2>
            <span className="text-xs text-ink-faint">Last six months</span>
          </header>
          <div className="px-5 pb-5">
            <BarPair
              rows={series.map((s) => ({ label: monthLabel(s.key), a: s.sales, b: s.purchases }))}
              labelA="Sales"
              labelB="Purchases"
            />
            <div className="mt-5 pt-4 border-t border-rule grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-ink-muted">Sales this month</p>
                <p className="display text-xl mt-1 text-ink">{inr(thisMonth?.sales ?? 0)}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Collected this month</p>
                <p className="display text-xl mt-1 text-signal-green">{inr(thisMonth?.received ?? 0)}</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* --------------------------- recent invoices --------------------------- */}
      <section className="sheet mt-6">
        <header className="flex items-baseline justify-between gap-3 px-5 pt-4 pb-3">
          <h2 className="text-[0.9375rem] font-medium text-ink">Latest invoices</h2>
          <Link href="/invoices" className="text-xs text-bottle-700 hover:underline underline-offset-2">
            All invoices
          </Link>
        </header>
        {recentInvoices.length === 0 ? (
          <EmptyState
            title="No invoices yet"
            body="Raise the first one and it starts tracking what you are owed."
            action={
              allows("invoice.create") ? (
                <Link href="/invoices/new" className="btn btn-primary">
                  <IconPlus className="w-4 h-4" /> New invoice
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div className="px-5 pb-4">
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Invoice</Th>
                    <Th>Customer</Th>
                    <Th>Raised</Th>
                    <Th right>Amount</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {recentInvoices.map((inv) => {
                    const customer = store.customers.find((c) => c.id === inv.customer_id);
                    const row = receivables.find((r) => r.invoice.id === inv.id);
                    return (
                      <tr key={inv.id} className="hover:bg-canvas/60">
                        <Td>
                          <Link href={`/invoices/${inv.id}`} className="text-bottle-700 hover:underline underline-offset-2">
                            {inv.invoice_no}
                          </Link>
                        </Td>
                        <Td className="max-w-[200px] truncate text-ink-soft">{customer?.name ?? "—"}</Td>
                        <Td className="whitespace-nowrap text-ink-muted">{fmtDate(inv.invoice_date)}</Td>
                        <Td right><Money value={inv.grand_total} /></Td>
                        <Td><StatusBadge status={row?.status ?? inv.status} /></Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          </div>
        )}
      </section>
    </>
  );
}

function Legend({ swatch, label, value }: { swatch: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <i className={`w-2 h-2 rounded-full ${swatch}`} />
      <dt className="text-ink-muted">{label}</dt>
      <dd className="text-ink tnum">{value}</dd>
    </div>
  );
}

function KeyValue({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[0.8125rem] text-ink-soft">{label}</p>
        {sub && <p className="text-2xs text-ink-faint mt-0.5">{sub}</p>}
      </div>
      <p className="text-sm text-ink shrink-0 tnum">{value}</p>
    </div>
  );
}

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
