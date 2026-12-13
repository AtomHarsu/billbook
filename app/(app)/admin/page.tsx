"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import {
  adminListBusinesses,
  adminListUsers,
  adminSetInvoiceLimit,
  adminSetUserRole,
  explain,
  type AdminBusiness,
  type AdminUser,
} from "@/lib/supabase/queries";
import { ROLE_LABEL } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import {
  Card,
  EmptyState,
  Modal,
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
import type { Role } from "@/lib/types";

/**
 * For the people who run BillBook itself: every business that has signed up,
 * how many invoices it has used, its free-trial limit (changeable per
 * business), and a way to restore a locked-out admin.
 */
export default function AdminPage() {
  const store = useStore();
  const { toast, toastNode } = useToast();
  const [rows, setRows] = useState<AdminBusiness[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [usersFor, setUsersFor] = useState<AdminBusiness | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersError, setUsersError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await adminListBusinesses());
      setError(null);
    } catch (e) {
      setError(explain(e));
      setRows([]);
    }
  }, []);

  useEffect(() => {
    if (store.isPlatformAdmin) void load();
  }, [store.isPlatformAdmin, load]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) => !term || [r.business_name, r.owner_name, r.email, r.mobile].filter(Boolean).some((v) => String(v).toLowerCase().includes(term))
    );
  }, [rows, q]);

  if (!store.isPlatformAdmin) {
    return (
      <Card>
        <EmptyState
          title="This page is for BillBook administrators"
          body="Your account isn't set up as one."
          action={
            <Link href="/dashboard" className="btn btn-secondary">
              Back to overview
            </Link>
          }
        />
      </Card>
    );
  }

  async function saveLimit(r: AdminBusiness, value: number | null) {
    setBusyId(r.id);
    try {
      await adminSetInvoiceLimit(r.id, value);
      setRows((all) => (all ?? []).map((x) => (x.id === r.id ? { ...x, invoice_limit: value } : x)));
      setDrafts((d) => {
        const { [r.id]: _gone, ...rest } = d;
        void _gone;
        return rest;
      });
      toast(value === null ? `${r.business_name}: unlimited invoices` : `${r.business_name}: limit set to ${value}`);
      if (r.id === store.business.id) await store.reload();
    } catch (e) {
      toast(explain(e));
    }
    setBusyId(null);
  }

  async function openUsers(r: AdminBusiness) {
    setUsersFor(r);
    setUsers([]);
    setUsersError(null);
    try {
      setUsers(await adminListUsers(r.id));
    } catch (e) {
      setUsersError(explain(e));
    }
  }

  async function setRole(u: AdminUser, role: Role) {
    try {
      await adminSetUserRole(u.id, role);
      setUsers((all) => all.map((x) => (x.id === u.id ? { ...x, role, active: true } : x)));
      toast(`${u.name} is now ${ROLE_LABEL[role]}`);
    } catch (e) {
      setUsersError(explain(e));
    }
  }

  const totals = {
    businesses: rows?.length ?? 0,
    invoices: (rows ?? []).reduce((s, r) => s + r.invoice_count, 0),
    atLimit: (rows ?? []).filter((r) => r.invoice_limit != null && r.invoice_count >= r.invoice_limit).length,
  };

  return (
    <>
      <PageHeader
        title="Administration"
        subtitle="Every business on BillBook, its invoice allowance, and access recovery."
      />

      <StatStrip
        className="mb-5"
        items={[
          { label: "Businesses", value: String(totals.businesses) },
          { label: "Invoices created", value: String(totals.invoices) },
          { label: "At their limit", value: String(totals.atLimit), tone: totals.atLimit ? "warn" : "default" },
        ]}
      />

      {error && (
        <div className="mb-4 rounded-lg bg-signal-redsoft border border-signal-red/20 px-3 py-2 text-sm text-signal-red">
          {error} If this is the first time, run migration 002 in Supabase.
        </div>
      )}

      <div className="mb-4">
        <SearchInput value={q} onChange={setQ} placeholder="Search business, owner, email or mobile…" />
      </div>

      {rows === null ? (
        <p className="text-sm text-ink-faint">Loading…</p>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState title="No businesses found" />
        </Card>
      ) : (
        <Card padded={false}>
          <div className="px-5 pb-4 pt-3">
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Business</Th>
                    <Th>Signed up</Th>
                    <Th right>Users</Th>
                    <Th right>Invoices used</Th>
                    <Th>Invoice limit</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => {
                    const unlimited = r.invoice_limit === null || r.invoice_limit === undefined;
                    const draft = drafts[r.id];
                    const dirty = draft !== undefined && draft !== (unlimited ? "" : String(r.invoice_limit));
                    const full = !unlimited && r.invoice_count >= (r.invoice_limit ?? 0);
                    return (
                      <tr key={r.id} className="hover:bg-canvas/60">
                        <Td>
                          <div className="font-medium text-ink">{r.business_name}</div>
                          <div className="text-xs text-ink-muted">
                            {r.owner_name}
                            {r.email ? ` · ${r.email}` : ""}
                          </div>
                        </Td>
                        <Td className="whitespace-nowrap text-ink-muted">{fmtDate(r.created_at.slice(0, 10))}</Td>
                        <Td right className="tnum">{r.user_count}</Td>
                        <Td right className="tnum">
                          {r.invoice_count}
                          {full && <div className="text-2xs text-signal-red">limit reached</div>}
                        </Td>
                        <Td>
                          <div className="flex items-center gap-2">
                            <input
                              className="input w-24"
                              type="number"
                              min={0}
                              inputMode="numeric"
                              placeholder="Unlimited"
                              aria-label={`Invoice limit for ${r.business_name}`}
                              value={draft ?? (unlimited ? "" : String(r.invoice_limit))}
                              onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                            />
                            <button
                              className="btn btn-primary btn-sm"
                              disabled={!dirty || busyId === r.id}
                              onClick={() => {
                                const n = (draft ?? "").trim();
                                void saveLimit(r, n === "" ? null : Math.max(0, Math.floor(Number(n))));
                              }}
                            >
                              Save
                            </button>
                            {unlimited && <Pill tone="brand">Unlimited</Pill>}
                          </div>
                        </Td>
                        <Td right>
                          <button className="btn btn-secondary btn-sm" onClick={() => void openUsers(r)}>
                            Users
                          </button>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
            <p className="mt-3 text-2xs text-ink-faint">
              Clear the box and save for unlimited invoices. New sign-ups start at 25 invoices. Drafts and cancelled
              invoices count towards the limit.
            </p>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(usersFor)}
        onClose={() => setUsersFor(null)}
        title={usersFor ? `Users of ${usersFor.business_name}` : "Users"}
        wide
        footer={
          <button className="btn btn-secondary" onClick={() => setUsersFor(null)}>
            Close
          </button>
        }
      >
        {usersError && <p className="mb-3 text-[0.8125rem] text-signal-red">{usersError}</p>}
        {users.length === 0 && !usersError ? (
          <p className="text-sm text-ink-faint">Loading…</p>
        ) : (
          <ul className="divide-y divide-rule-soft">
            {users.map((u) => (
              <li key={u.id} className="py-3 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-ink">
                    {u.name} {!u.active && <Pill>Deactivated</Pill>}
                  </div>
                  <div className="text-xs text-ink-muted">{u.email}</div>
                </div>
                <div className="w-44">
                  <Select value={u.role} onChange={(e) => void setRole(u, e.target.value as Role)} aria-label={`Role for ${u.name}`}>
                    {(["admin", "accountant", "staff", "viewer"] as Role[]).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </Select>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-2xs text-ink-faint">
          Changing a role here also reactivates the person. Use it to give a locked-out owner their admin access back.
        </p>
      </Modal>
      {toastNode}
    </>
  );
}
