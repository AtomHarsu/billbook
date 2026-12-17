"use client";

import RowActions from "@/components/RowActions";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { customerSummary } from "@/lib/selectors";
import { inr, inrShort } from "@/lib/format";
import { downloadCSV } from "@/lib/export";
import PartyForm, { toDraft, type PartyDraft } from "@/components/PartyForm";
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
  Td,
  Th,
  useToast,
} from "@/components/ui";
import { IconChevron, IconDownload, IconPlus } from "@/components/icons";

type Filter = "all" | "outstanding" | "overdue" | "settled" | "inactive";

export default function CustomersPage() {
  const store = useStore();
  const { customers, business, allows, saveCustomer } = store;
  const { toast, toastNode } = useToast();

  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<PartyDraft>(toDraft(null, business.state));

  const rows = useMemo(
    () =>
      customers
        .map((c) => ({ customer: c, summary: customerSummary(c, store) }))
        .sort((a, b) => b.summary.outstanding - a.summary.outstanding),
    [customers, store]
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter(({ customer, summary }) => {
      if (filter === "inactive" && customer.active) return false;
      if (filter !== "inactive" && !customer.active) return false;
      if (filter === "outstanding" && summary.outstanding <= 0.01) return false;
      if (filter === "overdue" && summary.overdue <= 0.01) return false;
      if (filter === "settled" && summary.outstanding > 0.01) return false;
      if (!term) return true;
      return [customer.name, customer.contact_person, customer.mobile, customer.email, customer.gstin, customer.state]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term));
    });
  }, [rows, q, filter]);

  const totals = useMemo(
    () => ({
      count: rows.filter((r) => r.customer.active).length,
      outstanding: rows.reduce((s, r) => s + r.summary.outstanding, 0),
      overdue: rows.reduce((s, r) => s + r.summary.overdue, 0),
      advances: rows.reduce((s, r) => s + r.summary.advance, 0),
    }),
    [rows]
  );

  function exportCSV() {
    downloadCSV(
      "customers",
      ["Customer", "Contact", "Mobile", "Email", "GSTIN", "State", "Terms (days)", "Invoiced", "Received", "Outstanding", "Overdue"],
      filtered.map(({ customer: c, summary: s }) => [
        c.name, c.contact_person ?? "", c.mobile, c.email ?? "", c.gstin ?? "", c.state,
        c.payment_terms_days, s.invoiced.toFixed(2), s.settled.toFixed(2),
        s.outstanding.toFixed(2), s.overdue.toFixed(2),
      ])
    );
  }

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle={`${totals.count} active · ${inr(totals.outstanding)} receivable`}
        actions={
          <>
            <button className="btn btn-secondary btn-sm sm:min-h-[44px] sm:text-sm" onClick={exportCSV}>
              <IconDownload className="w-4 h-4" />
              Export
            </button>
            {allows("customer.manage") && (
              <button
                className="btn btn-primary btn-sm sm:min-h-[44px] sm:text-sm"
                onClick={() => {
                  setDraft(toDraft(null, business.state));
                  setFormOpen(true);
                }}
              >
                <IconPlus className="w-4 h-4" />
                Add customer
              </button>
            )}
          </>
        }
      />

      <StatStrip
        className="mb-5"
        items={[
          { label: "Active customers", value: String(totals.count) },
          { label: "Total receivable", value: inrShort(totals.outstanding), tone: "brand" },
          { label: "Overdue", value: inrShort(totals.overdue), tone: "bad" },
          { label: "Advances held", value: inrShort(totals.advances), hint: "Not yet put against an invoice" },
        ]}
      />

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="flex-1">
          <SearchInput value={q} onChange={setQ} placeholder="Search name, mobile, GSTIN…" />
        </div>
        <Select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className="sm:w-56">
          <option value="all">All active customers</option>
          <option value="outstanding">With outstanding balance</option>
          <option value="overdue">With overdue payments</option>
          <option value="settled">Fully settled</option>
          <option value="inactive">Deactivated</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            title={q || filter !== "all" ? "No customers match" : "No customers yet"}
            body={
              q || filter !== "all"
                ? "Try a different search or filter."
                : "Add your first customer to start raising invoices."
            }
            action={
              allows("customer.manage") && !q ? (
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setDraft(toDraft(null, business.state));
                    setFormOpen(true);
                  }}
                >
                  <IconPlus className="w-4 h-4" /> Add customer
                </button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          {/* mobile cards */}
          <div className="lg:hidden space-y-3">
            {filtered.map(({ customer: c, summary: s }) => (
              <Link key={c.id} href={`/customers/${c.id}`} className="sheet p-4 flex items-start gap-3 active:bg-canvas">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-ink truncate">{c.name}</span>
                    {!c.active && <Pill>Inactive</Pill>}
                  </div>
                  <div className="text-xs text-ink-muted mt-0.5 truncate">
                    {c.mobile} · {c.state}
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    {s.overdue > 0.01 && <Pill tone="red">{inr(s.overdue)} overdue</Pill>}
                    {s.openDocs > 0 && <Pill>{s.openDocs} open</Pill>}
                    {s.advance > 0.01 && <Pill tone="green">{inr(s.advance)} advance</Pill>}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xs text-ink-muted">Outstanding</div>
                  <div className="font-bold tabular-nums text-ink">{inr(s.outstanding)}</div>
                  <IconChevron className="w-4 h-4 text-ink-faint ml-auto mt-1" />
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
                    <Th>Customer</Th>
                    <Th>Mobile</Th>
                    <Th>State</Th>
                    <Th>Terms</Th>
                    <Th right>Invoiced</Th>
                    <Th right>Received</Th>
                    <Th right>Outstanding</Th>
                    <Th right>Overdue</Th>
                    <Th right>Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(({ customer: c, summary: s }) => (
                    <tr key={c.id} className="hover:bg-canvas">
                      <Td>
                        <Link href={`/customers/${c.id}`} className="font-semibold text-bottle-700 hover:underline">
                          {c.name}
                        </Link>
                        {!c.active && <span className="ml-2"><Pill>Inactive</Pill></span>}
                        {c.contact_person && (
                          <div className="text-2xs text-ink-muted">{c.contact_person}</div>
                        )}
                      </Td>
                      <Td className="text-ink-soft whitespace-nowrap">{c.mobile}</Td>
                      <Td className="text-ink-soft">{c.state}</Td>
                      <Td className="text-ink-soft whitespace-nowrap">
                        {c.payment_terms_days === 0 ? "Immediate" : `${c.payment_terms_days} days`}
                      </Td>
                      <Td right><Money value={s.invoiced} /></Td>
                      <Td right><Money value={s.settled} tone="good" /></Td>
                      <Td right><Money value={s.outstanding} bold /></Td>
                      <Td right>
                        {s.overdue > 0.01 ? <Money value={s.overdue} tone="bad" bold /> : <span className="text-ink-faint">—</span>}
                      </Td>
                      <Td right>
                        <RowActions
                          kind="customer"
                          id={c.id}
                          name={c.name}
                          canEdit={store.allows("customer.manage")}
                          onEdit={() => {
                            setDraft(toDraft(c, business.state));
                            setFormOpen(true);
                          }}
                        />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          </Card>
        </>
      )}

      <PartyForm
        open={formOpen}
        kind="customer"
        initial={draft}
        businessState={business.state}
        onClose={() => setFormOpen(false)}
        onSave={(d) => {
          saveCustomer({
            id: d.id,
            name: d.name,
            contact_person: d.contact_person || undefined,
            mobile: d.mobile,
            email: d.email || undefined,
            billing_address: d.address || undefined,
            gstin: d.gstin || undefined,
            state: d.state,
            opening_balance: d.opening_balance,
            payment_terms_days: d.payment_terms_days,
            reminders_enabled: d.reminders_enabled,
          });
          setFormOpen(false);
          toast(d.id ? "Customer updated" : "Customer added");
        }}
      />
      {toastNode}
    </>
  );
}
