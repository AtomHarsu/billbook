"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { dueReminders, openBills, openInvoices, type ReminderItem } from "@/lib/selectors";
import { fmtDate, inr, inrShort } from "@/lib/format";
import { shareByEmail, shareOnWhatsApp } from "@/lib/export";
import {
  Card,
  EmptyState,
  PageHeader,
  Pill,
  StatStrip,
  Tabs,
  Toggle,
  useToast,
} from "@/components/ui";
import { IconBell, IconClock, IconSettings, IconWarning, IconWhatsApp } from "@/components/icons";

type Tab = "receivable" | "payable";

export default function RemindersPage() {
  const store = useStore();
  const { toast, toastNode } = useToast();
  const [tab, setTab] = useState<Tab>("receivable");
  const [sent, setSent] = useState<string[]>([]);

  const all = useMemo(() => dueReminders(store, store.reminders), [store]);
  const items = useMemo(() => all.filter((r) => r.side === tab), [all, tab]);
  const active = useMemo(() => items.filter((r) => r.remindersEnabled), [items]);
  const muted = useMemo(() => items.filter((r) => !r.remindersEnabled), [items]);

  const overdueTotal = active.filter((r) => r.daysOut > 0).reduce((s, r) => s + r.balance, 0);
  const dueTodayTotal = active.filter((r) => r.daysOut === 0).reduce((s, r) => s + r.balance, 0);
  const upcomingTotal = active.filter((r) => r.daysOut < 0).reduce((s, r) => s + r.balance, 0);

  const receivableCount = all.filter((r) => r.side === "receivable" && r.remindersEnabled).length;
  const payableCount = all.filter((r) => r.side === "payable" && r.remindersEnabled).length;

  const totalOpen = useMemo(
    () => (tab === "receivable" ? openInvoices(store).length : openBills(store).length),
    [tab, store]
  );

  const groups: { key: string; label: string; tone: "red" | "amber" | "brand"; rows: ReminderItem[] }[] = [
    { key: "overdue", label: "Overdue", tone: "red", rows: active.filter((r) => r.daysOut > 0) },
    { key: "today", label: "Due today", tone: "amber", rows: active.filter((r) => r.daysOut === 0) },
    { key: "upcoming", label: "Coming up", tone: "brand", rows: active.filter((r) => r.daysOut < 0) },
  ];

  function message(r: ReminderItem): string {
    if (r.side === "receivable") {
      if (r.daysOut > 0)
        return (
          `Dear ${r.partyName},\n\nInvoice ${r.docNo} for ${inr(r.balance)} was due on ${fmtDate(r.dueDate)} ` +
          `and is now ${r.daysOut} day${r.daysOut > 1 ? "s" : ""} overdue.\n\nKindly arrange the payment at the earliest.\n\n` +
          `${store.business.business_name}\n${store.business.mobile}`
        );
      if (r.daysOut === 0)
        return (
          `Dear ${r.partyName},\n\nThis is a gentle reminder that invoice ${r.docNo} for ${inr(r.balance)} ` +
          `is due today.\n\nThank you.\n\n${store.business.business_name}\n${store.business.mobile}`
        );
      return (
        `Dear ${r.partyName},\n\nInvoice ${r.docNo} for ${inr(r.balance)} is due on ${fmtDate(r.dueDate)} ` +
        `(${-r.daysOut} day${-r.daysOut > 1 ? "s" : ""} from now).\n\nThank you.\n\n${store.business.business_name}`
      );
    }
    return (
      `Payment due to ${r.partyName}\nBill ${r.docNo} · ${inr(r.balance)} · due ${fmtDate(r.dueDate)}` +
      (r.daysOut > 0 ? ` (${r.daysOut} days overdue)` : "")
    );
  }

  return (
    <>
      <PageHeader
        title="Payment reminders"
        subtitle="Generated automatically from due dates and your reminder schedule"
        actions={
          <Link href="/settings?tab=reminders" className="btn btn-secondary btn-sm sm:min-h-[44px] sm:text-sm">
            <IconSettings className="w-4 h-4" />
            Reminder settings
          </Link>
        }
      />

      <StatStrip
        className="mb-5"
        items={[
          {
            label: "Overdue",
            value: inrShort(overdueTotal),
            tone: overdueTotal > 0 ? "bad" : "default",
            hint: `${groups[0]!.rows.length} to chase`,
          },
          {
            label: "Due today",
            value: inrShort(dueTodayTotal),
            tone: dueTodayTotal > 0 ? "warn" : "default",
            hint: `${groups[1]!.rows.length} items`,
          },
          {
            label: "Coming up",
            value: inrShort(upcomingTotal),
            tone: upcomingTotal > 0 ? "brand" : "default",
            hint: `${groups[2]!.rows.length} items`,
          },
          {
            label: "Open documents",
            value: String(totalOpen),
            hint: tab === "receivable" ? "Unpaid invoices" : "Unpaid bills",
          },
        ]}
      />

      <div className="mb-5">
        <Tabs<Tab>
          tabs={[
            { id: "receivable", label: "To collect", count: receivableCount },
            { id: "payable", label: "To pay", count: payableCount },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      <div className="rounded-lg border border-rule bg-white px-4 py-3 mb-5 flex items-start gap-3">
        <IconBell className="w-5 h-5 text-bottle-700 shrink-0 mt-0.5" />
        <div className="text-xs text-ink-soft">
          <p className="font-semibold text-ink text-sm">
            Your schedule:{" "}
            {store.reminders.days_before.length > 0
              ? `${store.reminders.days_before.join(" & ")} days before`
              : "no advance reminder"}
            {store.reminders.on_due_date ? ", on the due date" : ""}
            {store.reminders.days_after.length > 0 ? `, then ${store.reminders.days_after.join(", ")} days after` : ""}.
          </p>
          <p className="mt-1">
            Channels on: {channelList(store.reminders)}. Sending is manual from this screen until the backend
            scheduler and WhatsApp/email services are connected — the queue below is exactly what it will send.
          </p>
        </div>
      </div>

      {active.length === 0 ? (
        <Card>
          <EmptyState
            title="Nothing to chase"
            body={
              tab === "receivable"
                ? "No customer invoices match your reminder schedule today."
                : "No vendor bills match your reminder schedule today."
            }
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {groups
            .filter((g) => g.rows.length > 0)
            .map((g) => (
              <Card
                key={g.key}
                title={
                  <span className="flex items-center gap-2">
                    {g.key === "overdue" ? (
                      <IconWarning className="w-4 h-4 text-signal-red" />
                    ) : (
                      <IconClock className="w-4 h-4 text-ink-faint" />
                    )}
                    {g.label}
                    <Pill tone={g.tone}>{g.rows.length}</Pill>
                  </span>
                }
                padded={false}
              >
                <ul className="divide-y divide-rule-soft">
                  {g.rows.map((r) => {
                    const done = sent.includes(r.key);
                    return (
                      <li key={r.key} className="px-4 py-3">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Link
                                href={
                                  r.side === "receivable"
                                    ? `/customers/${r.partyId}`
                                    : `/vendors/${r.partyId}`
                                }
                                className="font-semibold text-ink hover:underline truncate"
                              >
                                {r.partyName}
                              </Link>
                              {r.daysOut > 0 && <Pill tone="red">{r.daysOut}d overdue</Pill>}
                              {r.daysOut === 0 && <Pill tone="amber">Due today</Pill>}
                              {r.daysOut < 0 && <Pill tone="brand">in {-r.daysOut}d</Pill>}
                              {done && <Pill tone="green">Sent</Pill>}
                            </div>
                            <div className="text-xs text-ink-muted mt-0.5">
                              <Link
                                href={r.side === "receivable" ? `/invoices/${r.docId}` : `/bills/${r.docId}`}
                                className="hover:underline font-medium"
                              >
                                {r.docNo}
                              </Link>{" "}
                              · due {fmtDate(r.dueDate)} · {r.partyMobile}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold tabular-nums text-ink mr-1">{inr(r.balance)}</span>
                            {r.side === "receivable" ? (
                              <>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    shareOnWhatsApp(r.partyMobile, message(r));
                                    setSent((s) => [...s, r.key]);
                                  }}
                                >
                                  <IconWhatsApp className="w-4 h-4" />
                                  <span className="hidden sm:inline">WhatsApp</span>
                                </button>
                                {r.partyEmail && (
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                      shareByEmail(
                                        r.partyEmail!,
                                        `Payment reminder — invoice ${r.docNo}`,
                                        message(r)
                                      );
                                      setSent((s) => [...s, r.key]);
                                    }}
                                  >
                                    Email
                                  </button>
                                )}
                                <Link
                                  href={`/payments/new?direction=in&party=${r.partyId}&invoice=${r.docId}`}
                                  className="btn btn-primary btn-sm"
                                >
                                  Record
                                </Link>
                              </>
                            ) : (
                              <Link
                                href={`/payments/new?direction=out&party=${r.partyId}&bill=${r.docId}`}
                                className="btn btn-primary btn-sm"
                              >
                                Pay now
                              </Link>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ))}
        </div>
      )}

      {muted.length > 0 && (
        <Card className="mt-5" title={`Reminders turned off (${muted.length})`} padded={false}>
          <ul className="divide-y divide-rule-soft">
            {muted.map((r) => (
              <li key={r.key} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-sm font-medium text-ink-soft truncate">{r.partyName}</span>
                  <span className="text-xs text-ink-muted ml-2">
                    {r.docNo} · due {fmtDate(r.dueDate)}
                  </span>
                </div>
                <span className="text-sm tabular-nums text-ink-soft shrink-0">{inr(r.balance)}</span>
              </li>
            ))}
          </ul>
          <div className="px-4 py-3 border-t border-rule-soft text-xs text-ink-muted">
            Turn reminders back on from each {tab === "receivable" ? "customer" : "vendor"} record.
          </div>
        </Card>
      )}

      {store.allows("reminders.manage") && (
        <Card className="mt-5" title="Quick channel switches">
          <Toggle
            checked={store.reminders.channel_in_app}
            onChange={(v) => store.updateReminders({ channel_in_app: v })}
            label="In-app notifications"
            hint="Badge and alerts inside BillBook."
          />
          <Toggle
            checked={store.reminders.channel_email}
            onChange={(v) => store.updateReminders({ channel_email: v })}
            label="Email reminders"
            hint="Sent to the customer's email ID where available."
          />
          <Toggle
            checked={store.reminders.channel_push}
            onChange={(v) => store.updateReminders({ channel_push: v })}
            label="Mobile push notifications"
            hint="Needs the mobile app and push service."
          />
          <Toggle
            checked={store.reminders.channel_whatsapp}
            onChange={(v) => {
              store.updateReminders({ channel_whatsapp: v });
              if (v) toast("WhatsApp needs the Business API before it can send automatically");
            }}
            label="WhatsApp reminders"
            hint="Automatic sending needs the WhatsApp Business API; manual sharing works today."
          />
        </Card>
      )}
      {toastNode}
    </>
  );
}

function channelList(r: {
  channel_in_app: boolean;
  channel_email: boolean;
  channel_push: boolean;
  channel_whatsapp: boolean;
}): string {
  const on = [
    r.channel_in_app && "in-app",
    r.channel_email && "email",
    r.channel_push && "push",
    r.channel_whatsapp && "WhatsApp",
  ].filter(Boolean) as string[];
  return on.length ? on.join(", ") : "none";
}
