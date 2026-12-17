"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import DeleteRecord from "@/components/DeleteRecord";
import { customerLedger, customerSummary, openInvoices } from "@/lib/selectors";
import { invoiceStatus, paidAgainst, unallocatedAmount } from "@/lib/calc";
import { fmtDate, inr } from "@/lib/format";
import { downloadCSV, printPage, shareOnWhatsApp } from "@/lib/export";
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
import {
  IconDownload,
  IconEdit,
  IconLedger,
  IconPlus,
  IconPrint,
  IconWhatsApp,
} from "@/components/icons";

type Tab = "invoices" | "payments" | "ledger";

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const store = useStore();
  const { toast, toastNode } = useToast();
  const [tab, setTab] = useState<Tab>("invoices");
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<PartyDraft>(toDraft(null, store.business.state));
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  const customer = store.customers.find((c) => c.id === params.id);

  const summary = useMemo(
    () => (customer ? customerSummary(customer, store) : null),
    [customer, store]
  );
  const invoices = useMemo(
    () =>
      customer
        ? [...store.invoices]
            .filter((i) => i.customer_id === customer.id)
            .sort((a, b) => (a.invoice_date < b.invoice_date ? 1 : -1))
        : [],
    [customer, store.invoices]
  );
  const payments = useMemo(
    () =>
      customer
        ? [...store.payments]
            .filter((p) => p.direction === "in" && p.party_id === customer.id)
            .sort((a, b) => (a.payment_date < b.payment_date ? 1 : -1))
        : [],
    [customer, store.payments]
  );
  const ledger = useMemo(
    () => (customer ? customerLedger(customer, store) : []),
    [customer, store]
  );
  const openRows = useMemo(
    () => (customer ? openInvoices(store).filter((r) => r.invoice.customer_id === customer.id) : []),
    [customer, store]
  );

  if (!customer || !summary) {
    return (
      <Card>
        <EmptyState
          title="Customer not found"
          body="This customer may have been removed."
          action={
            <Link href="/customers" className="btn btn-primary">
              Back to customers
            </Link>
          }
        />
      </Card>
    );
  }

  function exportLedger() {
    downloadCSV(
      `ledger-${customer!.name.replace(/\s+/g, "-").toLowerCase()}`,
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

  function sendStatement() {
    const lines = openRows
      .slice(0, 10)
      .map((r) => `${r.invoice.invoice_no} · due ${fmtDate(r.invoice.due_date)} · ${inr(r.balance)}`)
      .join("\n");
    shareOnWhatsApp(
      customer!.mobile,
      `Dear ${customer!.contact_person || customer!.name},\n\n` +
        `Outstanding statement from ${store.business.business_name}:\n\n${lines || "No pending invoices."}\n\n` +
        `Total outstanding: ${inr(summary!.outstanding)}\n\nKindly arrange the payment. Thank you.`
    );
  }

  return (
    <>
      <PageHeader
        back={{ href: "/customers", label: "Customers" }}
        title={customer.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{customer.mobile}</span>
            {customer.email && <span className="truncate">{customer.email}</span>}
            <span>{customer.state}</span>
            {customer.gstin && <span className="font-mono text-2xs">{customer.gstin}</span>}
            {!customer.active && <Pill>Deactivated</Pill>}
          </span>
        }
        actions={
          <>
            <button className="btn btn-secondary btn-sm" onClick={sendStatement}>
              <IconWhatsApp className="w-4 h-4" />
              Statement
            </button>
            {store.allows("payment.record") && (
              <Link
                href={`/payments/new?direction=in&party=${customer.id}`}
                className="btn btn-primary btn-sm"
              >
                <IconPlus className="w-4 h-4" />
                Record payment
              </Link>
            )}
            {store.allows("customer.manage") && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setDraft(toDraft(customer, store.business.state));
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
        <StatTile label="Total invoiced" value={inr(summary.invoiced)} hint={`${invoices.length} invoices`} />
        <StatTile label="Total received" value={inr(summary.settled)} tone="good" hint={`${payments.length} receipts`} />
        <StatTile label="Outstanding" value={inr(summary.outstanding)} tone="brand" hint={`${summary.openDocs} open invoices`} />
        <StatTile label="Overdue" value={inr(summary.overdue)} tone={summary.overdue > 0 ? "bad" : "default"} />
      </div>

      {(customer.opening_balance > 0 || summary.advance > 0.01) && (
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {customer.opening_balance > 0 && (
            <span className="rounded-lg bg-rule-soft px-2.5 py-1 text-ink-soft">
              Opening balance {inr(customer.opening_balance)}
            </span>
          )}
          {summary.advance > 0.01 && (
            <span className="rounded-lg bg-bottle-50 px-2.5 py-1 text-signal-green">
              {inr(summary.advance)} advance not yet allocated
            </span>
          )}
          <span className="rounded-lg bg-rule-soft px-2.5 py-1 text-ink-soft">
            Payment terms {customer.payment_terms_days === 0 ? "immediate" : `${customer.payment_terms_days} days`}
          </span>
          {!customer.reminders_enabled && (
            <span className="rounded-lg bg-signal-ochresoft px-2.5 py-1 text-signal-ochre">Reminders off</span>
          )}
        </div>
      )}

      <div className="mt-6 mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Tabs<Tab>
          tabs={[
            { id: "invoices", label: "Invoices", count: invoices.length },
            { id: "payments", label: "Payments", count: payments.length },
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

      {tab === "invoices" && (
        <Card padded={false}>
          {invoices.length === 0 ? (
            <EmptyState title="No invoices for this customer" />
          ) : (
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Invoice</Th>
                    <Th>Date</Th>
                    <Th>Due</Th>
                    <Th right>Amount</Th>
                    <Th right>Received</Th>
                    <Th right>Balance</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => {
                    const paid = paidAgainst(inv.id, store.payments);
                    const status = invoiceStatus(inv, store.payments);
                    const bal = status === "cancelled" || inv.status === "draft" ? 0 : inv.grand_total - paid;
                    return (
                      <tr key={inv.id} className="hover:bg-canvas">
                        <Td>
                          <Link href={`/invoices/${inv.id}`} className="font-semibold text-bottle-700 hover:underline">
                            {inv.invoice_no}
                          </Link>
                        </Td>
                        <Td className="text-ink-soft whitespace-nowrap">{fmtDate(inv.invoice_date)}</Td>
                        <Td className="text-ink-soft whitespace-nowrap">{fmtDate(inv.due_date)}</Td>
                        <Td right><Money value={inv.grand_total} /></Td>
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
            <EmptyState title="No payments received yet" />
          ) : (
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Receipt</Th>
                    <Th>Date</Th>
                    <Th>Mode</Th>
                    <Th>Reference</Th>
                    <Th>Against</Th>
                    <Th right>Amount</Th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => {
                    const unalloc = unallocatedAmount(p);
                    return (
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
                          {p.allocations.length === 0 ? (
                            <Pill tone="green">Advance</Pill>
                          ) : (
                            p.allocations
                              .map((a) => store.invoices.find((i) => i.id === a.target_id)?.invoice_no ?? "—")
                              .join(", ")
                          )}
                          {unalloc > 0.01 && p.allocations.length > 0 && (
                            <span className="ml-1 text-signal-green">+{inr(unalloc)} advance</span>
                          )}
                        </Td>
                        <Td right><Money value={p.amount} tone="good" bold /></Td>
                      </tr>
                    );
                  })}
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
            <span className="text-sm font-semibold text-ink">Customer ledger</span>
            <span className="ml-auto text-xs text-ink-muted">
              Closing balance:{" "}
              <strong className="text-ink">{inr(ledger[ledger.length - 1]?.balance ?? 0)}</strong>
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
                    <Th right>Debit</Th>
                    <Th right>Credit</Th>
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
                      <Td right>{r.credit ? <Money value={r.credit} tone="good" /> : <span className="text-ink-faint">—</span>}</Td>
                      <Td right><Money value={r.balance} bold /></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </Card>
      )}

      {store.allows("customer.manage") && (
        <div className="no-print mt-6 flex justify-end">
          <button className="btn btn-danger btn-sm" onClick={() => setConfirmDeactivate(true)}>
            {customer.active ? "Deactivate customer" : "Reactivate customer"}
          </button>
        </div>
      )}

      <DeleteRecord kind="customer" id={customer.id} name={customer.name} redirect="/customers" />

      <PartyForm
        open={formOpen}
        kind="customer"
        initial={draft}
        businessState={store.business.state}
        onClose={() => setFormOpen(false)}
        onSave={(d) => {
          store.saveCustomer({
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
          toast("Customer updated");
        }}
      />

      <ConfirmDialog
        open={confirmDeactivate}
        title={customer.active ? "Deactivate this customer?" : "Reactivate this customer?"}
        body={
          customer.active
            ? "Their invoices, payments and ledger are kept. They will be hidden from new invoices and reminders."
            : "They will appear again in customer lists and reminders."
        }
        confirmLabel={customer.active ? "Deactivate" : "Reactivate"}
        onCancel={() => setConfirmDeactivate(false)}
        onConfirm={() => {
          store.setCustomerActive(customer.id, !customer.active);
          setConfirmDeactivate(false);
          toast(customer.active ? "Customer deactivated" : "Customer reactivated");
          if (customer.active) router.push("/customers");
        }}
      />
      {toastNode}
    </>
  );
}
