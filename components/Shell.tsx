"use client";

import { MarkTile } from "./Logo";
import InstallApp, { InstallBanner } from "./InstallApp";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { dueReminders } from "@/lib/selectors";
import { initials } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/permissions";
import {
  IconBell,
  IconBill,
  IconBox,
  IconClose,
  IconDashboard,
  IconInvoice,
  IconLogout,
  IconMenu,
  IconPlus,
  IconReport,
  IconSearch,
  IconSettings,
  IconShield,
  IconTruck,
  IconUsers,
  IconWallet,
} from "./icons";

interface NavItem {
  href: string;
  label: string;
  short: string;
  Icon: (p: { className?: string }) => React.JSX.Element;
}

/* Grouped the way the work actually splits: what you raise, who you deal
   with, and what you look at. */
const NAV_GROUPS: { heading: string; items: NavItem[] }[] = [
  {
    heading: "Daybook",
    items: [
      { href: "/dashboard", label: "Overview", short: "Overview", Icon: IconDashboard },
      { href: "/invoices", label: "Sales invoices", short: "Invoices", Icon: IconInvoice },
      { href: "/bills", label: "Purchase bills", short: "Bills", Icon: IconBill },
      { href: "/inventory", label: "Inventory", short: "Inventory", Icon: IconBox },
      { href: "/payments", label: "Payments", short: "Payments", Icon: IconWallet },
    ],
  },
  {
    heading: "Parties",
    items: [
      { href: "/customers", label: "Customers", short: "Customers", Icon: IconUsers },
      { href: "/vendors", label: "Vendors", short: "Vendors", Icon: IconTruck },
    ],
  },
  {
    heading: "Follow-up",
    items: [
      { href: "/reminders", label: "Reminders", short: "Reminders", Icon: IconBell },
      { href: "/reports", label: "Reports", short: "Reports", Icon: IconReport },
      { href: "/search", label: "Search", short: "Search", Icon: IconSearch },
      { href: "/settings", label: "Settings", short: "Settings", Icon: IconSettings },
    ],
  },
];

/** Only for the people who run Nvoice itself. */
const ADMIN_GROUP = {
  heading: "Nvoice",
  items: [{ href: "/admin", label: "Administration", short: "Admin", Icon: IconShield }] as NavItem[],
};

const NAV = NAV_GROUPS.flatMap((g) => g.items);
const MOBILE_NAV = ["/dashboard", "/invoices", "/payments", "/customers", "/reports"];

export default function Shell({ children }: { children: React.ReactNode }) {
  const store = useStore();
  const pathname = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);

  const reminderCount = useMemo(
    () => dueReminders(store, store.reminders).filter((r) => r.remindersEnabled && r.daysOut >= 0).length,
    [store]
  );

  const groups = store.isPlatformAdmin ? [...NAV_GROUPS, ADMIN_GROUP] : NAV_GROUPS;
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const mobileItems = NAV.filter((n) => MOBILE_NAV.includes(n.href));

  return (
    <div className="min-h-screen lg:flex">
      {/* ------------------------- desktop rail ------------------------- */}
      <aside className="no-print hidden lg:flex lg:flex-col w-[232px] shrink-0 bg-bottle-900 h-screen sticky top-0">
        <div className="px-5 pt-6 pb-5">
          <BrandMark name={store.business.business_name} />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-3 space-y-6">
          {groups.map((group) => (
            <div key={group.heading}>
              <p className="px-3 pb-2 text-2xs text-bottle-200/50">{group.heading}</p>
              <div className="space-y-0.5">
                {group.items.map(({ href, label, Icon }) => {
                  const active = isActive(href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      className={`relative flex items-center gap-3 rounded px-3 py-2 text-[0.8125rem] transition-colors ${
                        active
                          ? "bg-bottle-800 text-white"
                          : "text-bottle-100/70 hover:text-white hover:bg-bottle-800/50"
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-[2px] rounded-r bg-bottle-200" />
                      )}
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      <span className="truncate">{label}</span>
                      {href === "/reminders" && reminderCount > 0 && (
                        <span className="ml-auto text-2xs text-white bg-signal-red rounded-full min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center">
                          {reminderCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <UserBlock />
      </aside>

      {/* -------------------------- content ---------------------------- */}
      <div className="flex-1 min-w-0">
        <header className="no-print lg:hidden sticky top-0 z-30 bg-bottle-900 text-white">
          <div className="flex items-center gap-1 px-3 h-14">
            <button onClick={() => setDrawer(true)} className="p-2 -ml-1 text-bottle-100" aria-label="Open menu">
              <IconMenu />
            </button>
            <Link href="/dashboard" className="min-w-0 flex-1 px-1">
              <div className="font-serif text-[0.9375rem] truncate leading-tight">
                {store.business.business_name}
              </div>
            </Link>
            <Link href="/reminders" className="relative p-2 text-bottle-100" aria-label="Reminders">
              <IconBell />
              {reminderCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-signal-red text-white text-[10px] font-medium flex items-center justify-center">
                  {reminderCount > 9 ? "9+" : reminderCount}
                </span>
              )}
            </Link>
            <Link href="/search" className="p-2 text-bottle-100" aria-label="Search">
              <IconSearch />
            </Link>
          </div>
          <InstallBanner />
        </header>

        <main className="px-5 py-7 sm:px-8 lg:px-12 lg:py-10 pb-28 lg:pb-14 max-w-[1180px] mx-auto">
          {store.syncError && (
            <div
              role="alert"
              className="no-print mb-6 flex items-start gap-3 border-l-2 border-signal-red bg-signal-redsoft px-4 py-3 text-[0.8125rem] text-signal-red"
            >
              <p className="flex-1">
                <span className="font-medium">A change couldn't be saved.</span> {store.syncError} The page now shows
                what's stored.
              </p>
              <button onClick={store.clearSyncError} className="underline underline-offset-2 shrink-0">
                Dismiss
              </button>
            </div>
          )}
          {children}
        </main>
      </div>

      {store.saving && (
        <div
          role="status"
          className="no-print fixed bottom-24 lg:bottom-6 right-4 z-40 bg-ink text-white text-2xs px-3 py-1.5 rounded shadow-lift"
        >
          Saving…
        </div>
      )}

      {/* --------------------------- drawer ---------------------------- */}
      {drawer && (
        <div className="no-print lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-[80%] max-w-[300px] bg-bottle-900 flex flex-col">
            <div className="flex items-center justify-between px-5 pt-6 pb-5">
              <BrandMark name={store.business.business_name} />
              <button onClick={() => setDrawer(false)} className="p-2 text-bottle-200" aria-label="Close menu">
                <IconClose />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 pb-3 space-y-6">
              {groups.map((group) => (
                <div key={group.heading}>
                  <p className="px-3 pb-2 text-2xs text-bottle-200/50">{group.heading}</p>
                  <div className="space-y-0.5">
                    {group.items.map(({ href, label, Icon }) => (
                      <Link
                        key={href}
                        href={href}
                        onClick={() => setDrawer(false)}
                        className={`flex items-center gap-3 rounded px-3 py-2.5 text-sm ${
                          isActive(href) ? "bg-bottle-800 text-white" : "text-bottle-100/70"
                        }`}
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0" />
                        <span className="truncate">{label}</span>
                        {href === "/reminders" && reminderCount > 0 && (
                          <span className="ml-auto text-2xs text-white bg-signal-red rounded-full min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center">
                            {reminderCount}
                          </span>
                        )}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </nav>
            <UserBlock onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}

      {/* ------------------------ mobile tab bar ----------------------- */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-paper border-t border-rule pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {mobileItems.map(({ href, short, Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={`relative flex flex-col items-center gap-1 pt-2.5 pb-2 text-[10px] ${
                  active ? "text-bottle-700" : "text-ink-muted"
                }`}
              >
                {active && <span className="absolute top-0 inset-x-5 h-[2px] rounded-b bg-bottle-700" />}
                <Icon className="w-[21px] h-[21px]" />
                {short}
              </Link>
            );
          })}
        </div>
      </nav>

      {store.allows("invoice.create") && (
        <Link
          href="/invoices/new"
          className="no-print lg:hidden fixed right-5 bottom-[84px] z-30 w-14 h-14 rounded-full bg-bottle-700 text-white shadow-float flex items-center justify-center active:bg-bottle-900"
          aria-label="New invoice"
        >
          <IconPlus className="w-6 h-6" />
        </Link>
      )}
    </div>
  );
}

function BrandMark({ name }: { name: string }) {
  return (
    <div className="min-w-0 flex items-center gap-2.5">
      <MarkTile size={36} />
      <div className="min-w-0">
        <div className="font-serif text-[1.0625rem] text-white leading-tight">Nvoice</div>
        <div className="text-2xs text-bottle-200/60 mt-0.5 truncate">{name}</div>
      </div>
    </div>
  );
}

function UserBlock({ onNavigate }: { onNavigate?: () => void }) {
  const { currentUser, logout, role } = useStore();
  const router = useRouter();
  if (!currentUser) return null;
  return (
    <div className="border-t border-white/10 p-3">
      <InstallApp />
      <div className="flex items-center gap-3 px-2 py-1.5">
        <div className="w-8 h-8 rounded-full bg-bottle-800 text-bottle-100 text-2xs font-medium flex items-center justify-center shrink-0 ring-1 ring-white/10">
          {initials(currentUser.name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[0.8125rem] text-white truncate">{currentUser.name}</div>
          <div className="text-2xs text-bottle-200/60 truncate">{ROLE_LABEL[role]}</div>
        </div>
        <button
          onClick={async () => {
            onNavigate?.();
            await logout();
            router.push("/login");
          }}
          className="p-2 text-bottle-200/60 hover:text-white"
          aria-label="Sign out"
          title="Sign out"
        >
          <IconLogout className="w-[18px] h-[18px]" />
        </button>
      </div>
    </div>
  );
}
