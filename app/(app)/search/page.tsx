"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { billStatus, invoiceStatus, paidAgainst } from "@/lib/calc";
import { fmtDate, inr } from "@/lib/format";
import {
  Card,
  EmptyState,
  PageHeader,
  Pill,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
} from "@/components/ui";
import { IconBill, IconChevron, IconInvoice, IconTruck, IconUsers, IconWallet } from "@/components/icons";

type Scope = "all" | "invoices" | "bills" | "payments" | "customers" | "vendors";

interface Hit {
  kind: Scope;
  id: string;
  title: string;
  sub: string;
  meta?: string;
  amount?: number;
  status?: string;
  href: string;
}

export default function SearchPage() {
  const store = useStore();
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const term = q.trim().toLowerCase();
  const digits = term.replace(/\D/g, "");

  const hits = useMemo<Hit[]>(() => {
    if (!term && !from && !to) return [];
    const out: Hit[] = [];
    const match = (...vals: (string | number | undefined)[]) =>
      !term ||
      vals.filter(Boolean).some((v) => String(v).toLowerCase().includes(term)) ||
      (digits.length >= 4 && vals.filter(Boolean).some((v) => String(v).replace(/\D/g, "").includes(digits)));
    const dateOk = (d: string) => (!from || d >= from) && (!to || d <= to);

    for (const inv of store.invoices) {
      const c = store.customers.find((x) => x.id === inv.customer_id);
      const st = invoiceStatus(inv, store.payments);
      if (!dateOk(inv.invoice_date)) continue;
      if (!match(inv.invoice_no, c?.name, c?.mobile, inv.grand_total, inv.due_date, ...inv.items.map((i) => i.description)))
        continue;
      out.push({
        kind: "invoices",
        id: inv.id,
        title: inv.invoice_no,
        sub: c?.name ?? "—",
        meta: `${fmtDate(inv.invoice_date)} · due ${fmtDate(inv.due_date)}`,
        amount: inv.grand_total,
        status: st,
        href: `/invoices/${inv.id}`,
      });
    }

    for (const bill of store.bills) {
      const v = store.vendors.find((x) => x.id === bill.vendor_id);
      if (!dateOk(bill.bill_date)) continue;
      if (!match(bill.vendor_invoice_no, v?.name, v?.mobile, bill.total_amount, bill.description, bill.due_date))
        continue;
      out.push({
        kind: "bills",
        id: bill.id,
        title: bill.vendor_invoice_no,
        sub: v?.name ?? "—",
        meta: `${fmtDate(bill.bill_date)} · due ${fmtDate(bill.due_date)}`,
        amount: bill.total_amount,
        status: billStatus(bill, store.payments),
        href: `/bills/${bill.id}`,
      });
    }

    for (const p of store.payments) {
      const party =
        p.direction === "in"
          ? store.customers.find((c) => c.id === p.party_id)
          : store.vendors.find((v) => v.id === p.party_id);
      if (!dateOk(p.payment_date)) continue;
      if (!match(p.voucher_no, party?.name, party?.mobile, p.reference, p.amount, p.remarks, p.mode)) continue;
      out.push({
        kind: "payments",
        id: p.id,
        title: p.voucher_no,
        sub: party?.name ?? "—",
        meta: `${fmtDate(p.payment_date)} · ${p.mode.toUpperCase()}${p.reference ? ` · ${p.reference}` : ""}`,
        amount: p.amount,
        status: p.direction === "in" ? "Money in" : "Money out",
        href: `/payments/${p.id}`,
      });
    }

    if (!from && !to) {
      for (const c of store.customers) {
        if (!match(c.name, c.mobile, c.email, c.gstin, c.contact_person, c.state)) continue;
        const open = store.invoices
          .filter((i) => i.customer_id === c.id && i.status !== "draft" && i.status !== "cancelled")
          .reduce((s, i) => s + (i.grand_total - paidAgainst(i.id, store.payments)), 0);
        out.push({
          kind: "customers",
          id: c.id,
          title: c.name,
          sub: c.mobile,
          meta: `${c.state}${c.gstin ? ` · ${c.gstin}` : ""}`,
          amount: open + c.opening_balance,
          href: `/customers/${c.id}`,
        });
      }

      for (const v of store.vendors) {
        if (!match(v.name, v.mobile, v.email, v.gstin, v.contact_person, v.state)) continue;
        const open = store.bills
          .filter((b) => b.vendor_id === v.id && b.status !== "cancelled")
          .reduce((s, b) => s + (b.total_amount - paidAgainst(b.id, store.payments)), 0);
        out.push({
          kind: "vendors",
          id: v.id,
          title: v.name,
          sub: v.mobile,
          meta: `${v.state}${v.gstin ? ` · ${v.gstin}` : ""}`,
          amount: open + v.opening_balance,
          href: `/vendors/${v.id}`,
        });
      }
    }

    return out;
  }, [term, digits, from, to, store]);

  const filtered = useMemo(
    () =>
      hits.filter((h) => {
        if (scope !== "all" && h.kind !== scope) return false;
        if (status !== "all" && h.status !== status) return false;
        return true;
      }),
    [hits, scope, status]
  );

  const counts = useMemo(
    () => ({
      all: hits.length,
      invoices: hits.filter((h) => h.kind === "invoices").length,
      bills: hits.filter((h) => h.kind === "bills").length,
      payments: hits.filter((h) => h.kind === "payments").length,
      customers: hits.filter((h) => h.kind === "customers").length,
      vendors: hits.filter((h) => h.kind === "vendors").length,
    }),
    [hits]
  );

  const hasQuery = Boolean(term || from || to);

  return (
    <>
      <PageHeader
        title="Search"
        subtitle="Invoice number, customer, vendor, mobile number, amount, reference or date"
      />

      <div className="space-y-3 mb-5">
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="Try INV-0007, 98250, Krishna, 24000, NEFT-HDFC…"
        />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="col-span-2">
            <option value="all">Any payment status</option>
            <option value="draft">Draft</option>
            <option value="sent">Sent</option>
            <option value="unpaid">Unpaid</option>
            <option value="partially_paid">Partly paid</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
            <option value="cancelled">Cancelled</option>
            <option value="Money in">Money in</option>
            <option value="Money out">Money out</option>
          </Select>
          <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        </div>
        {hasQuery && (
          <button
            className="text-xs font-semibold text-bottle-700 hover:underline"
            onClick={() => {
              setQ("");
              setStatus("all");
              setFrom("");
              setTo("");
              setScope("all");
            }}
          >
            Clear search
          </button>
        )}
      </div>

      {hasQuery && (
        <div className="mb-5">
          <Tabs<Scope>
            tabs={[
              { id: "all", label: "Everything", count: counts.all },
              { id: "invoices", label: "Invoices", count: counts.invoices },
              { id: "bills", label: "Bills", count: counts.bills },
              { id: "payments", label: "Payments", count: counts.payments },
              { id: "customers", label: "Customers", count: counts.customers },
              { id: "vendors", label: "Vendors", count: counts.vendors },
            ]}
            active={scope}
            onChange={setScope}
          />
        </div>
      )}

      {!hasQuery ? (
        <Card>
          <EmptyState
            title="Search across your whole book"
            body="One box for invoices, bills, payments, customers and vendors. Add a date range to narrow it down."
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState title="No matches" body="Check the spelling, or try just the number." />
        </Card>
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-rule-soft">
            {filtered.slice(0, 200).map((h) => (
              <li key={`${h.kind}-${h.id}`}>
                <Link href={h.href} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas">
                  <span className="w-8 h-8 rounded-lg bg-rule-soft text-ink-muted flex items-center justify-center shrink-0">
                    <KindIcon kind={h.kind} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-ink truncate">{h.title}</span>
                      {h.status &&
                        (h.status === "Money in" || h.status === "Money out" ? (
                          <Pill tone={h.status === "Money in" ? "green" : "brand"}>{h.status}</Pill>
                        ) : (
                          <StatusBadge status={h.status} />
                        ))}
                    </span>
                    <span className="block text-sm text-ink-soft truncate">{h.sub}</span>
                    {h.meta && <span className="block text-2xs text-ink-faint truncate">{h.meta}</span>}
                  </span>
                  {h.amount !== undefined && (
                    <span className="text-right shrink-0">
                      <span className="block font-semibold tabular-nums text-ink">{inr(h.amount)}</span>
                      <span className="block text-2xs text-ink-faint capitalize">
                        {h.kind === "customers" ? "outstanding" : h.kind === "vendors" ? "payable" : ""}
                      </span>
                    </span>
                  )}
                  <IconChevron className="w-4 h-4 text-ink-faint shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
          {filtered.length > 200 && (
            <p className="px-4 py-3 border-t border-rule-soft text-xs text-ink-muted">
              Showing the first 200 of {filtered.length} matches — narrow the search to see more.
            </p>
          )}
        </Card>
      )}
    </>
  );
}

function KindIcon({ kind }: { kind: Scope }) {
  const cls = "w-4 h-4";
  if (kind === "invoices") return <IconInvoice className={cls} />;
  if (kind === "bills") return <IconBill className={cls} />;
  if (kind === "payments") return <IconWallet className={cls} />;
  if (kind === "vendors") return <IconTruck className={cls} />;
  return <IconUsers className={cls} />;
}
