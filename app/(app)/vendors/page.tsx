"use client";

import RowActions from "@/components/RowActions";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { vendorSummary } from "@/lib/selectors";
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

export default function VendorsPage() {
  const store = useStore();
  const { vendors, business, allows, saveVendor } = store;
  const { toast, toastNode } = useToast();

  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<PartyDraft>(toDraft(null, business.state));

  const rows = useMemo(
    () =>
      vendors
        .map((v) => ({ vendor: v, summary: vendorSummary(v, store) }))
        .sort((a, b) => b.summary.outstanding - a.summary.outstanding),
    [vendors, store]
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter(({ vendor: v, summary: s }) => {
      if (filter === "inactive" && v.active) return false;
      if (filter !== "inactive" && !v.active) return false;
      if (filter === "outstanding" && s.outstanding <= 0.01) return false;
      if (filter === "overdue" && s.overdue <= 0.01) return false;
      if (filter === "settled" && s.outstanding > 0.01) return false;
      if (!term) return true;
      return [v.name, v.contact_person, v.mobile, v.email, v.gstin, v.state]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(term));
    });
  }, [rows, q, filter]);

  const totals = useMemo(
    () => ({
      count: rows.filter((r) => r.vendor.active).length,
      outstanding: rows.reduce((s, r) => s + r.summary.outstanding, 0),
      overdue: rows.reduce((s, r) => s + r.summary.overdue, 0),
      billed: rows.reduce((s, r) => s + r.summary.invoiced, 0),
    }),
    [rows]
  );

  function exportCSV() {
    downloadCSV(
      "vendors",
      ["Vendor", "Contact", "Mobile", "Email", "GSTIN", "State", "Terms (days)", "Billed", "Paid", "Outstanding", "Overdue"],
      filtered.map(({ vendor: v, summary: s }) => [
        v.name, v.contact_person ?? "", v.mobile, v.email ?? "", v.gstin ?? "", v.state,
        v.payment_terms_days, s.invoiced.toFixed(2), s.settled.toFixed(2),
        s.outstanding.toFixed(2), s.overdue.toFixed(2),
      ])
    );
  }

  return (
    <>
      <PageHeader
        title="Vendors"
        subtitle={`${totals.count} active · ${inr(totals.outstanding)} payable`}
        actions={
          <>
            <button className="btn btn-secondary btn-sm sm:min-h-[44px] sm:text-sm" onClick={exportCSV}>
              <IconDownload className="w-4 h-4" />
              Export
            </button>
            {allows("vendor.manage") && (
              <button
                className="btn btn-primary btn-sm sm:min-h-[44px] sm:text-sm"
                onClick={() => {
                  setDraft(toDraft(null, business.state));
                  setFormOpen(true);
                }}
              >
                <IconPlus className="w-4 h-4" />
                Add vendor
              </button>
            )}
          </>
        }
      />

      <StatStrip
        className="mb-5"
        items={[
          { label: "Active vendors", value: String(totals.count) },
          { label: "Total purchases", value: inrShort(totals.billed) },
          { label: "Total payable", value: inrShort(totals.outstanding), tone: "warn" },
          { label: "Overdue", value: inrShort(totals.overdue), tone: "bad" },
        ]}
      />

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="flex-1">
          <SearchInput value={q} onChange={setQ} placeholder="Search name, mobile, GSTIN…" />
        </div>
        <Select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className="sm:w-56">
          <option value="all">All active vendors</option>
          <option value="outstanding">With outstanding balance</option>
          <option value="overdue">With overdue payments</option>
          <option value="settled">Fully settled</option>
          <option value="inactive">Deactivated</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            title={q || filter !== "all" ? "No vendors match" : "No vendors yet"}
            body={
              q || filter !== "all"
                ? "Try a different search or filter."
                : "Add a vendor to start recording purchase bills."
            }
            action={
              allows("vendor.manage") && !q ? (
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setDraft(toDraft(null, business.state));
                    setFormOpen(true);
                  }}
                >
                  <IconPlus className="w-4 h-4" /> Add vendor
                </button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          <div className="lg:hidden space-y-3">
            {filtered.map(({ vendor: v, summary: s }) => (
              <Link key={v.id} href={`/vendors/${v.id}`} className="sheet p-4 flex items-start gap-3 active:bg-canvas">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-ink truncate">{v.name}</span>
                    {!v.active && <Pill>Inactive</Pill>}
                  </div>
                  <div className="text-xs text-ink-muted mt-0.5 truncate">
                    {v.mobile} · {v.state}
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    {s.overdue > 0.01 && <Pill tone="red">{inr(s.overdue)} overdue</Pill>}
                    {s.openDocs > 0 && <Pill>{s.openDocs} open bills</Pill>}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xs text-ink-muted">Payable</div>
                  <div className="font-bold tabular-nums text-ink">{inr(s.outstanding)}</div>
                  <IconChevron className="w-4 h-4 text-ink-faint ml-auto mt-1" />
                </div>
              </Link>
            ))}
          </div>

          <Card className="hidden lg:block" padded={false}>
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Vendor</Th>
                    <Th>Mobile</Th>
                    <Th>State</Th>
                    <Th>Terms</Th>
                    <Th right>Billed</Th>
                    <Th right>Paid</Th>
                    <Th right>Payable</Th>
                    <Th right>Overdue</Th>
                    <Th right>Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(({ vendor: v, summary: s }) => (
                    <tr key={v.id} className="hover:bg-canvas">
                      <Td>
                        <Link href={`/vendors/${v.id}`} className="font-semibold text-bottle-700 hover:underline">
                          {v.name}
                        </Link>
                        {!v.active && <span className="ml-2"><Pill>Inactive</Pill></span>}
                        {v.contact_person && <div className="text-2xs text-ink-muted">{v.contact_person}</div>}
                      </Td>
                      <Td className="text-ink-soft whitespace-nowrap">{v.mobile}</Td>
                      <Td className="text-ink-soft">{v.state}</Td>
                      <Td className="text-ink-soft whitespace-nowrap">
                        {v.payment_terms_days === 0 ? "Immediate" : `${v.payment_terms_days} days`}
                      </Td>
                      <Td right><Money value={s.invoiced} /></Td>
                      <Td right><Money value={s.settled} /></Td>
                      <Td right><Money value={s.outstanding} bold /></Td>
                      <Td right>
                        {s.overdue > 0.01 ? <Money value={s.overdue} tone="bad" bold /> : <span className="text-ink-faint">—</span>}
                      </Td>
                      <Td right>
                        <RowActions
                          kind="vendor"
                          id={v.id}
                          name={v.name}
                          canEdit={store.allows("vendor.manage")}
                          onEdit={() => {
                            setDraft(toDraft(v, business.state));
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
        kind="vendor"
        initial={draft}
        businessState={business.state}
        onClose={() => setFormOpen(false)}
        onSave={(d) => {
          saveVendor({
            id: d.id,
            name: d.name,
            contact_person: d.contact_person || undefined,
            mobile: d.mobile,
            email: d.email || undefined,
            address: d.address || undefined,
            gstin: d.gstin || undefined,
            state: d.state,
            opening_balance: d.opening_balance,
            payment_terms_days: d.payment_terms_days,
            bank_details: d.bank_details || undefined,
            reminders_enabled: d.reminders_enabled,
          });
          setFormOpen(false);
          toast(d.id ? "Vendor updated" : "Vendor added");
        }}
      />
      {toastNode}
    </>
  );
}
