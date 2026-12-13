# BillBook — Invoice & Payment Management

Version 1 **website**, built with Next.js 14 (App Router), TypeScript and Tailwind CSS.
Mobile-first and fully responsive, in line with the spec: GST invoicing, customer
receivables, vendor payables, payment history, automatic reminders and the twelve V1
reports.

Supabase is the chosen backend. The schema, RLS policies and all queries are written
and included, but nothing is connected yet — the site runs today on realistic sample
data, so every screen can be reviewed before any keys exist.

---

## Running it

```bash
npm install
npm run dev          # http://localhost:3000
```

```bash
npm run build && npm start    # production build
```

Sign in with any of the demo accounts on the login screen (tap one to open it) —
they show the four roles. Any password of 4+ characters works until Supabase Auth
is connected.

| Account | Role | Can do |
|---|---|---|
| rakesh@shreebalajitraders.in | Admin / Owner | Everything, including users and settings |
| nilesh@shreebalajitraders.in | Accountant | Invoices, bills, payments, reports |
| priya@shreebalajitraders.in | Staff | Create invoices, manage customers |
| ca@mehtaassociates.in | Viewer | Read-only |

Sample data lives in the browser tab (sessionStorage), so a refresh keeps your
work and closing the tab clears it. **Settings → Security & data → Reset** restores
the original book.

---

## What is built

| Spec section | Where it is |
|---|---|
| 2. Registration & business profile | `/register`, `/settings` → Business profile |
| 3. Dashboard | `/dashboard` — eight widgets, recent invoices, upcoming/overdue, 6-month chart |
| 4. Customer management | `/customers`, `/customers/[id]` — history, ledger, statement, CSV |
| 5. Vendor management | `/vendors`, `/vendors/[id]` — purchase history, payments, ledger |
| 6. Sales invoices | `/invoices`, `/invoices/new`, `/invoices/[id]` — multi-item, GST, draft, print/PDF, WhatsApp/email, cancel with reason |
| 7. Purchase bills | `/bills` — vendor bills, attachment name, bill-wise outstanding |
| 8. Payment management | `/payments`, `/payments/new` — full/partial, one payment across many invoices, many payments on one invoice, advances |
| 9. Automatic reminders | `/reminders` + `/settings` → Reminders — before / on / after due date, per-party mute, channel switches |
| 10. Reports & records | `/reports` — all twelve reports, date and party filters, CSV and print |
| 11. Search & filters | `/search` — one box across invoices, bills, payments, customers, vendors |
| 12. Users & permissions | `/settings` → Users & roles — four roles, permission matrix in `lib/permissions.ts` |
| 13. Website requirements | Responsive throughout: sidebar on desktop, bottom tab bar + drawer on mobile |
| 14. Security & data | `/settings` → Security — what is live now, what the Supabase step adds |

### Design

The look is built around what the app is — a bound account ledger — rather than
a generic SaaS kit:

- **Deep teal** is the brand ink (bank passbooks, ledger cloth), on a stone
  canvas with white paper for documents. Colour elsewhere only ever carries
  meaning: red is overdue, ochre is what you owe, green is money collected.
- **Newsreader** for mastheads and figures, **Instrument Sans** for the
  interface, both self-hosted via `@fontsource` so the app loads fast on a weak
  connection and never depends on a font CDN. Tabular lining numerals are the
  default everywhere, so rupee columns line up down the page.
- **Hairlines over boxes.** Tables are ruled like a ledger and figures sit in
  divided strips; elevation is reserved for things that genuinely float, which
  is the modal and the mobile compose button.
- The dashboard leads with **one figure** — what you are owed — and a bar
  showing how the year's invoicing splits into collected, not yet due and
  overdue. Everything else on the page stays quiet.

### Deliberate choices

- **GST is derived, not typed.** Customer state vs business state decides IGST
  against CGST+SGST. All of it is in `lib/calc.ts`, rounded to paise at each step —
  no floating-point drift in totals.
- **Status is computed, never stored stale.** `paid` / `partially_paid` / `overdue`
  come from the payment allocations and today's date. Only `draft` and `cancelled`
  are manual.
- **Financial records are not deleted.** Invoices and bills are cancelled with a
  reason, which lands in the audit trail. Only an admin can delete a payment entry.
- **PDF today = browser print.** Every invoice, receipt and report has a print
  stylesheet, so "Print / PDF" produces a clean document and saves as PDF. Swap
  `printPage()` in `lib/export.ts` for a server-rendered PDF endpoint when the
  backend lands.
- **Excel today = CSV.** Opens directly in Excel and Google Sheets, with a BOM so
  the rupee sign survives.

---

## Project layout

```
app/
  login/  register/          public pages
  (app)/                      signed-in area — auth gate + Shell
    dashboard/ invoices/ bills/ payments/
    customers/ vendors/ reminders/ reports/ search/ settings/
components/
  Shell.tsx                   responsive nav (sidebar / drawer / bottom bar)
  ui.tsx                      cards, tables, modal, tabs, toasts, chart
  InvoiceForm.tsx BillForm.tsx PartyForm.tsx
lib/
  types.ts                    domain types — column-for-column with the SQL schema
  calc.ts                     GST, totals, balances, status, ageing
  selectors.ts                dashboard, summaries, ledgers, reminder queue
  reports.ts                  the twelve reports
  store.tsx                   single data store — the one file Supabase replaces
  mock.ts                     sample business, 8 customers, 6 vendors, 19 invoices…
  permissions.ts  format.ts  export.ts
  supabase/client.ts          inert until keys are set
  supabase/queries.ts         every query, ready to swap in
supabase/schema.sql           tables, RLS, views, numbering functions, storage
```

---

## Connecting Supabase (the last step)

1. **Create the project** at supabase.com, then copy the keys:

   ```bash
   cp .env.example .env.local
   # NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   # NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   ```

2. **Run the schema.** Paste `supabase/schema.sql` into the SQL editor and run it
   once. It creates every table, the Row Level Security policies that keep each
   business's book private, the `invoice_balances` / `bill_balances` views, the
   atomic numbering functions, and the two storage buckets.

3. **Swap the store.** `lib/store.tsx` is the only file that holds data. Each action
   in it has a matching function in `lib/supabase/queries.ts` — replace the body
   and keep the signature:

   | Store action | Query |
   |---|---|
   | `login` | `signIn` |
   | `register` | `registerBusiness` |
   | initial load | `fetchBook` |
   | `saveCustomer` / `saveVendor` | `upsertCustomer` / `upsertVendor` |
   | `createInvoice` / `updateInvoice` / `cancelInvoice` | same names |
   | `createBill` / `updateBill` / `cancelBill` | same names |
   | `createPayment` / `deletePayment` | same names |
   | `updateBusiness` / `updateReminders` / `saveUser` | `updateBusiness` / `updateReminderSettings` / `upsertUser` |

   No page or component changes — they all read through `useStore()`.

4. **Turn on the project settings**: email auth, daily backups (Pro plan),
   and point-in-time recovery if you want it.

### Still to wire after Supabase

- **Automatic sending** of reminders — a scheduled Edge Function reading
  `reminder_settings`, writing `reminder_log` so nothing sends twice. The queue it
  will walk is exactly what `/reminders` shows today.
- **Email / push / WhatsApp** services. WhatsApp needs the Business API; manual
  WhatsApp and email sharing already work from every invoice and reminder.
- **File upload** for vendor bill attachments and the business logo —
  `uploadBillAttachment` is written; the UI records the file name today.
- **Server-side PDF** if you want attachments on emails rather than browser print.

---

## After the website

The same Supabase backend serves the mobile app, so the Flutter or React Native
build reuses this schema, these queries and the rules in `lib/calc.ts` without
change. `lib/types.ts` is the contract to port first.

Phase 2 items from the spec (inventory, quotations, orders, expenses, cash & bank
book, GST returns, TDS, recurring invoices, payment gateway, multi-branch) are
untouched by design — the schema leaves room for each.


---

## Update: Dec 2026 enhancements

Run `supabase/migrations/002_enhancements.sql` in the Supabase SQL editor (after `schema.sql`). It is safe to run twice.

| Change | Where |
|---|---|
| **Logo upload fixed.** Storage was missing a SELECT policy, which upsert needs. | migration 002, `lib/supabase/queries.ts` |
| **Admin lock-out fixed.** The last admin can no longer be demoted or deactivated (UI and database). Businesses already locked out are repaired by the migration. | `protect_last_admin` trigger, Settings → Users |
| **Real PDF invoices.** Download PDF, Share PDF and WhatsApp now send an actual PDF file. On phones the share sheet attaches it; on computers it is downloaded and WhatsApp opens with the message. | `lib/invoicePdf.ts`, `lib/export.ts` |
| **Digital signature** uploaded in Settings → Business profile; prints on invoices and PDFs. | `businesses.signature_url` |
| **Inventory** with stock on hand, low-stock alerts, adjustments and stock history. Pick products on invoices; record stock received on purchase bills. | `/inventory`, `lib/inventory.ts` |
| **Free-trial limit.** New businesses may create 25 invoices; existing ones stay unlimited. The limit is changeable per business at `/admin`. Enforced in the database. | `businesses.invoice_limit`, `/admin` |

### One-time setup after the migration

1. Make yourself a platform administrator (SQL editor):
   `insert into platform_admins (email) values ('you@example.com') on conflict do nothing;`
   Sign in with that email and an **Administration** entry appears in the menu.
2. Open sign-ups for everyone. In Supabase → Authentication, check that **Allow new users to sign up** is on (it is on for this project, and "Confirm email" is off). If you ever turn "Confirm email" on, set up a custom SMTP provider first (Authentication → SMTP Settings), because Supabase's built-in mailer sends only a couple of emails per hour.

### Update: free bill reading and installable app

| Change | Where |
|---|---|
| **Read a bill from a photo.** On Purchase bills → Record, take or choose a photo; the vendor, bill number, date, amounts and GST rate are read **on the person's own device** with PaddleOCR (open source, MIT), so it is free and nothing is uploaded. The first read downloads a ~6 MB model (from Hugging Face) and a WebAssembly runtime (from jsDelivr); the browser keeps them. Always check the figures. Photos and screenshots only, not PDFs. | `lib/ocr.ts`, `lib/billParse.ts` |
| **Installable app (PWA).** BillBook can be installed on a phone or computer ("Install BillBook app" in the menu, or the browser's install button; on iPhone use Share → Add to Home Screen). Service worker by Serwist (open source). It only keeps the app's own files; business data is never cached, and an offline page appears when there is no connection. | `app/manifest.ts`, `sw/index.ts`, `app/offline/page.tsx`, `components/InstallApp.tsx` |

The service worker (`public/sw.js`) is generated during `npm run build` and is not committed.

