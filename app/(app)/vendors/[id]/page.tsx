"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import DeleteRecord from "@/components/DeleteRecord";
import { openBills, vendorLedger, vendorSummary } from "@/lib/selectors";
import { billStatus, paidAgainst } from "@/lib/calc";
import { fmtDate, inr } from "@/lib/format";
import { downloadCSV, printPage } from "@/lib/export";
import PartyForm, { toDraft, type PartyDraft } from "@/components/PartyForm";
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Money,
  PageHeader,
  Pill,
  StatTile,
  StatusBadge,
  Table,
  TableWrap,
  Tabs,
  Td,
  Th,
  useToast,
} from "@/components/ui";
import { IconDownload, IconEdit, IconLedger, IconPlus, IconPrint } from "@/components/icons";

type Tab = "bills" | "payments" | "ledger";

export default function VendorDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const store = useStore();
  const { toast, toastNode } = useToast();
  const [tab, setTab] = useState<Tab>("bills");
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<PartyDraft>(toDraft(null, store.business.state));
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  const vendor = store.vendors.find((v) => v.id === params.id);

  const summary = useMemo(() => (vendor ? vendorSummary(vendor, store) : null), [vendor, store]);
  const bills = useMemo(
    () =>
      vendor
        ? [...store.bills].filter((b) => b.vendor_id === vendor.id).sort((a, b) => (a.bill_date < b.bill_date ? 1 : -1))
        : [],
    [vendor, store.bills]
  );
  const payments = useMemo(
    () =>
      vendor
        ? [...store.payments]
            .filter((p) => p.direction === "out" && p.party_id === vendor.id)
            .sort((a, b) => (a.payment_date < b.payment_date ? 1 : -1))
        : [],
    [vendor, store.payments]
  );
  const ledger = useMemo(() => (vendor ? vendorLedger(vendor, store) : []), [vendor, store]);
  const upcoming = useMemo(
    () => (vendor ? openBills(store).filter((b) => b.bill.vendor_id === vendor.id) : []),
    [vendor, store]
  );

  if (!vendor || !summary) {
    return (
      <Card>
        <EmptyState
          title="Vendor not found"
          action={
            <Link href="/vendors" className="btn btn-primary">
              Back to vendors
            </Link>
          }
        />
      </Card>
    );
  }

  function exportLedger() {
    downloadCSV(
      `vendor-ledger-${vendor!.name.replace(/\s+/g, "-").toLowerCase()}`,
      ["Date", "Particulars", "Reference", "Debit", "Credit", "Balance"],
      ledger.map((r) => [
        r.date ? fmtDate(r.date) : "Opening",
        r.particulars,
        r.ref,
        r.debit ? r.debit.toFixed(2) : "",
        r.credit ? r.credit.toFixed(2) : "",
        r.balance.toFixed(2),
      ])
    );
  }

  return (
    <>
      <PageHeader
        back={{ href: "/vendors", label: "Vendors" }}
        title={vendor.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{vendor.mobile}</span>
            {vendor.email && <span className="truncate">{vendor.email}</span>}
            <span>{vendor.state}</span>
            {vendor.gstin && <span className="font-mono text-2xs">{vendor.gstin}</span>}
            {!vendor.active && <Pill>Deactivated</Pill>}
          </span>
        }
        actions={
          <>
            {store.allows("bill.manage") && (
              <Link href={`/bills/new?vendor=${vendor.id}`} className="btn btn-secondary btn-sm">
                <IconPlus className="w-4 h-4" />
                Add bill
              </Link>
            )}
            {store.allows("payment.record") && (
              <Link href={`/payments/new?direction=out&party=${vendor.id}`} className="btn btn-primary btn-sm">
                <IconPlus className="w-4 h-4" />
                Pay vendor
              </Link>
            )}
            {store.allows("vendor.manage") && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setDraft(toDraft(vendor, store.business.state));
                  setFormOpen(true);
                }}
              >
                <IconEdit className="w-4 h-4" />
                Edit
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label="Total bills" value={inr(summary.invoiced)} hint={`${bills.length} bills`} />
        <StatTile label="Total paid" value={inr(summary.settled)} hint={`${payments.length} payments`} />
        <StatTile label="Payable" value={inr(summary.outstanding)} tone="warn" hint={`${summary.openDocs} open bills`} />
        <StatTile label="Overdue" value={inr(summary.overdue)} tone={summary.overdue > 0 ? "bad" : "default"} />
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <span className="rounded-lg bg-rule-soft px-2.5 py-1 text-ink-soft">
          Payment terms {vendor.payment_terms_days === 0 ? "immediate" : `${vendor.payment_terms_days} days`}
        </span>
        {vendor.opening_balance > 0 && (
          <span className="rounded-lg bg-rule-soft px-2.5 py-1 text-ink-soft">
            Opening balance {inr(vendor.opening_balance)}
          </span>
        )}
        {upcoming.length > 0 && (
          <span className="rounded-lg bg-bottle-50 px-2.5 py-1 text-bottle-700">
            Next due {fmtDate(upcoming[0]!.bill.due_date)} · {inr(upcoming[0]!.balance)}
          </span>
        )}
        {vendor.bank_details && (
          <span className="rounded-lg bg-rule-soft px-2.5 py-1 text-ink-soft">{vendor.bank_details}</span>
        )}
      </div>

      <div className="mt-6 mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Tabs<Tab>
          tabs={[
            { id: "bills", label: "Purchase bills", count: bills.length },
            { id: "payments", label: "Payments made", count: payments.length },
            { id: "ledger", label: "Ledger", count: ledger.length },
          ]}
          active={tab}
          onChange={setTab}
        />
        <div className="no-print flex gap-2">
          <button className="btn btn-secondary btn-sm" onClick={exportLedger}>
            <IconDownload className="w-4 h-4" />
            Ledger CSV
          </button>
          <button className="btn btn-secondary btn-sm" onClick={printPage}>
            <IconPrint className="w-4 h-4" />
            Print
          </button>
        </div>
      </div>

      {tab === "bills" && (
        <Card padded={false}>
          {bills.length === 0 ? (
            <EmptyState title="No bills recorded for this vendor" />
          ) : (
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Bill no.</Th>
                    <Th>Date</Th>
                    <Th>Due</Th>
                    <Th right>Amount</Th>
                    <Th right>Paid</Th>
                    <Th right>Balance</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {bills.map((b) => {
                    const paid = paidAgainst(b.id, store.payments);
                    const status = billStatus(b, store.payments);
                    const bal = status === "cancelled" ? 0 : b.total_amount - paid;
                    return (
                      <tr key={b.id} className="hover:bg-canvas">
                        <Td>
                          <Link href={`/bills/${b.id}`} className="font-semibold text-bottle-700 hover:underline">
                            {b.vendor_invoice_no}
                          </Link>
                        </Td>
                        <Td className="text-ink-soft whitespace-nowrap">{fmtDate(b.bill_date)}</Td>
                        <Td className="text-ink-soft whitespace-nowrap">{fmtDate(b.due_date)}</Td>
                        <Td right><Money value={b.total_amount} /></Td>
                        <Td right><Money value={paid} tone="good" dash /></Td>
                        <Td right><Money value={bal} bold dash /></Td>
                        <Td><StatusBadge status={status} /></Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </Card>
      )}

      {tab === "payments" && (
        <Card padded={false}>
          {payments.length === 0 ? (
            <EmptyState title="No payments made yet" />
          ) : (
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Voucher</Th>
                    <Th>Date</Th>
                    <Th>Mode</Th>
                    <Th>Reference</Th>
                    <Th>Against</Th>
                    <Th right>Amount</Th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-canvas">
                      <Td className="whitespace-nowrap">
                        <Link href={`/payments/${p.id}`} className="font-semibold text-bottle-700 hover:underline">
                          {p.voucher_no}
                        </Link>
                      </Td>
                      <Td className="text-ink-soft whitespace-nowrap">{fmtDate(p.payment_date)}</Td>
                      <Td className="text-xs text-ink-soft capitalize">{p.mode}</Td>
                      <Td className="text-ink-soft text-xs">{p.reference ?? "—"}</Td>
                      <Td className="text-xs text-ink-soft">
                        {p.allocations.length === 0
                          ? "On account"
                          : p.allocations
                              .map((a) => store.bills.find((b) => b.id === a.target_id)?.vendor_invoice_no ?? "—")
                              .join(", ")}
                      </Td>
                      <Td right><Money value={p.amount} bold /></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </Card>
      )}

      {tab === "ledger" && (
        <Card padded={false}>
          <div className="px-4 py-3 border-b border-rule-soft flex items-center gap-2">
            <IconLedger className="w-4 h-4 text-ink-faint" />
            <span className="text-sm font-semibold text-ink">Vendor ledger</span>
            <span className="ml-auto text-xs text-ink-muted">
              Closing balance:{" "}
              <strong className="text-ink">{inr(Math.abs(ledger[ledger.length - 1]?.balance ?? 0))}</strong>
            </span>
          </div>
          {ledger.length === 0 ? (
            <EmptyState title="No ledger entries yet" />
          ) : (
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Particulars</Th>
                    <Th>Reference</Th>
                    <Th right>Debit (paid)</Th>
                    <Th right>Credit (billed)</Th>
                    <Th right>Balance</Th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((r, i) => (
                    <tr key={i} className="hover:bg-canvas">
                      <Td className="text-ink-soft whitespace-nowrap">{r.date ? fmtDate(r.date) : "Opening"}</Td>
                      <Td>{r.particulars}</Td>
                      <Td className="text-xs text-ink-muted">{r.ref}</Td>
                      <Td right>{r.debit ? <Money value={r.debit} /> : <span className="text-ink-faint">—</span>}</Td>
                      <Td right>{r.credit ? <Money value={r.credit} /> : <span className="text-ink-faint">—</span>}</Td>
                      <Td right><Money value={Math.abs(r.balance)} bold /></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </Card>
      )}

      {store.allows("vendor.manage") && (
        <div className="no-print mt-6 flex justify-end">
          <button className="btn btn-danger btn-sm" onClick={() => setConfirmDeactivate(true)}>
            {vendor.active ? "Deactivate vendor" : "Reactivate vendor"}
          </button>
        </div>
      )}

      <DeleteRecord kind="vendor" id={vendor.id} name={vendor.name} redirect="/vendors" />

      <PartyForm
        open={formOpen}
        kind="vendor"
        initial={draft}
        businessState={store.business.state}
        onClose={() => setFormOpen(false)}
        onSave={(d) => {
          store.saveVendor({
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
          toast("Vendor updated");
        }}
      />

      <ConfirmDialog
        open={confirmDeactivate}
        title={vendor.active ? "Deactivate this vendor?" : "Reactivate this vendor?"}
        body={
          vendor.active
            ? "Their bills, payments and ledger are kept. They will be hidden from new bills and notifications."
            : "They will appear again in vendor lists and notifications."
        }
        confirmLabel={vendor.active ? "Deactivate" : "Reactivate"}
        onCancel={() => setConfirmDeactivate(false)}
        onConfirm={() => {
          store.setVendorActive(vendor.id, !vendor.active);
          setConfirmDeactivate(false);
          toast(vendor.active ? "Vendor deactivated" : "Vendor reactivated");
          if (vendor.active) router.push("/vendors");
        }}
      />
      {toastNode}
    </>
  );
}
