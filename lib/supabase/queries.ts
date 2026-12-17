/**
 * Every database call the app makes, written against supabase/schema.sql.
 * lib/store.tsx is the only caller. Row Level Security does the real access
 * control; nothing here trusts the browser.
 */

import { getSupabase } from "./client";
import type {
  AuditEntry,
  Bill,
  BillItem,
  Business,
  Customer,
  Invoice,
  Payment,
  Product,
  ReminderSettings,
  StockAdjustment,
  User,
  Vendor,
} from "../types";

/** Postgres returns null for empty columns; the app's types use undefined. */
export function clean<T>(value: T): T {
  if (value === null) return undefined as unknown as T;
  if (Array.isArray(value)) return value.map(clean) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = clean(v);
    }
    return out as T;
  }
  return value;
}

/** A readable message for whatever Supabase threw. */
export function explain(e: unknown): string {
  const err = e as { message?: string; code?: string; details?: string } | undefined;
  if (!err) return "Something went wrong.";
  const text = err.message ?? "";
  if (/INVOICE_LIMIT_REACHED/.test(text))
    return "This account has used all of its invoices. Ask Nvoice support to raise your limit.";
  if (/LAST_ADMIN/.test(text))
    return "A business must keep at least one active admin. Make someone else an admin first.";
  if (/over_email_send_rate_limit|email rate limit|rate limit/i.test(text))
    return "Too many sign-up emails were sent just now. Please wait a few minutes and try again.";
  if (/Bucket not found/i.test(text))
    return "File storage isn't set up yet. Run the latest migration in Supabase, then try again.";
  if (/Payload too large|exceeded the maximum allowed size/i.test(text))
    return "That file is too large.";
  if (/violates row-level security/i.test(text) && /storage|object/i.test(text))
    return "The file couldn't be stored: storage permissions are missing. Run the latest migration in Supabase.";
  if (err.code === "23505") return "That number or name is already in use. Choose a different one.";
  if (err.code === "42501" || /row-level security/i.test(err.message ?? ""))
    return "Your role doesn't allow this change.";
  if (err.code === "23503") return "This record is linked to other entries and can't be changed that way.";
  if (/Failed to fetch|NetworkError/i.test(err.message ?? ""))
    return "Can't reach the server. Check your connection and try again.";
  return err.message ?? "Something went wrong.";
}

function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw res.error;
  return res.data;
}

/* --------------------------------- auth --------------------------------- */

export async function signIn(email: string, password: string) {
  const { error } = await getSupabase().auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await getSupabase().auth.signOut();
  if (error) throw error;
}

/** Returns true when a session exists straight away (email confirmation off). */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await getSupabase().auth.signUp({ email, password });
  if (error) throw error;
  return Boolean(data.session);
}

export async function hasSession(): Promise<boolean> {
  const { data } = await getSupabase().auth.getSession();
  return Boolean(data.session);
}

export async function changePassword(password: string) {
  const { error } = await getSupabase().auth.updateUser({ password });
  if (error) throw error;
}

export async function registerBusiness(input: {
  business_name: string;
  owner_name: string;
  mobile: string;
  email: string;
  state: string;
  country: string;
  fy_start: string;
  fy_end: string;
  gstin?: string;
  pan?: string;
  address?: string;
}) {
  const { error } = await getSupabase().rpc("register_business", {
    p_business_name: input.business_name,
    p_owner_name: input.owner_name,
    p_mobile: input.mobile,
    p_email: input.email,
    p_state: input.state,
    p_country: input.country,
    p_fy_start: input.fy_start,
    p_fy_end: input.fy_end,
    p_gstin: input.gstin || null,
    p_pan: input.pan || null,
    p_address: input.address || null,
  });
  if (error) throw error;
}

/** Attaches this login to a business_users row an admin created by email. */
export async function claimInvite() {
  await getSupabase().rpc("claim_invite");
}

/** The signed-in person's own business_users row, or null if they have none. */
export async function fetchProfile(): Promise<User | null> {
  const sb = getSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await sb
    .from("business_users")
    .select("id, business_id, name, email, mobile, role, active, created_at")
    .eq("auth_user_id", auth.user.id)
    .eq("active", true);
  if (error) throw error;
  if (!data || data.length === 0) return null;
  // A login can belong to several businesses. Take the one used last, else the
  // one where this person has the most access, else the oldest.
  let preferred: string | null = null;
  try {
    preferred = localStorage.getItem("billbook.business");
  } catch {
    /* ignore */
  }
  const rank: Record<string, number> = { admin: 0, accountant: 1, staff: 2, viewer: 3 };
  const pick =
    data.find((r) => r.business_id === preferred) ??
    [...data].sort((a, b) => (rank[a.role] ?? 9) - (rank[b.role] ?? 9) || a.created_at.localeCompare(b.created_at))[0];
  try {
    localStorage.setItem("billbook.business", pick.business_id);
  } catch {
    /* ignore */
  }
  const { created_at: _c, ...profile } = pick;
  void _c;
  return clean(profile) as User;
}

/* ------------------------------- the book ------------------------------- */

export async function fetchBusiness(id: string) {
  return clean(must(await getSupabase().from("businesses").select("*").eq("id", id).single())) as Business;
}

export async function fetchBook(businessId: string) {
  const sb = getSupabase();
  const [
    business, users, customers, vendors, invoices, items, bills, payments, allocations, reminders, audit,
    products, adjustments, billItems,
  ] =
    await Promise.all([
      sb.from("businesses").select("*").eq("id", businessId).single(),
      sb.from("business_users").select("*").eq("business_id", businessId).order("created_at"),
      sb.from("customers").select("*").eq("business_id", businessId).order("name"),
      sb.from("vendors").select("*").eq("business_id", businessId).order("name"),
      sb.from("invoices").select("*").eq("business_id", businessId).order("invoice_date", { ascending: false }).limit(5000),
      sb.from("invoice_items").select("*").limit(20000),
      sb.from("bills").select("*").eq("business_id", businessId).order("bill_date", { ascending: false }).limit(5000),
      sb.from("payments").select("*").eq("business_id", businessId).order("payment_date", { ascending: false }).limit(5000),
      sb.from("payment_allocations").select("*").limit(20000),
      sb.from("reminder_settings").select("*").eq("business_id", businessId).maybeSingle(),
      sb.from("audit_log").select("*").eq("business_id", businessId).order("at", { ascending: false }).limit(200),
      sb.from("products").select("*").eq("business_id", businessId).order("name"),
      sb.from("stock_adjustments").select("*").eq("business_id", businessId).order("adj_date", { ascending: false }).limit(5000),
      sb.from("bill_items").select("*").limit(20000),
    ]);

  for (const r of [business, users, customers, vendors, invoices, items, bills, payments, allocations, reminders, audit]) {
    if (r.error) throw r.error;
  }
  // Inventory tables arrive with migration 002. Until it has been run, the
  // rest of the book must still load, so a missing table is not an error.
  const inventoryReady = !products.error && !adjustments.error && !billItems.error;

  const itemsByInvoice = new Map<string, Invoice["items"]>();
  for (const it of clean(items.data ?? []) as (Invoice["items"][number] & { invoice_id: string; line_no: number })[]) {
    const list = itemsByInvoice.get(it.invoice_id) ?? [];
    list.push(it);
    itemsByInvoice.set(it.invoice_id, list);
  }
  const invoiceRows = (clean(invoices.data ?? []) as Invoice[]).map((inv) => ({
    ...inv,
    items: (itemsByInvoice.get(inv.id) ?? []).sort(
      (a, b) => (a as unknown as { line_no: number }).line_no - (b as unknown as { line_no: number }).line_no
    ),
  }));

  const billItemsByBill = new Map<string, BillItem[]>();
  if (inventoryReady) {
    for (const it of clean(billItems.data ?? []) as (BillItem & { bill_id: string })[]) {
      const list = billItemsByBill.get(it.bill_id) ?? [];
      list.push(it);
      billItemsByBill.set(it.bill_id, list);
    }
  }

  const allocByPayment = new Map<string, Payment["allocations"]>();
  for (const a of allocations.data ?? []) {
    const list = allocByPayment.get(a.payment_id) ?? [];
    list.push({ target_id: a.invoice_id ?? a.bill_id, amount: Number(a.amount) });
    allocByPayment.set(a.payment_id, list);
  }
  const paymentRows = (clean(payments.data ?? []) as Payment[]).map((p) => ({
    ...p,
    allocations: allocByPayment.get(p.id) ?? [],
  }));

  return {
    business: clean(business.data) as Business,
    users: clean(users.data ?? []) as User[],
    customers: clean(customers.data ?? []) as Customer[],
    vendors: clean(vendors.data ?? []) as Vendor[],
    invoices: invoiceRows,
    bills: (clean(bills.data ?? []) as Bill[]).map((b) => ({ ...b, items: billItemsByBill.get(b.id) ?? [] })),
    products: inventoryReady ? (clean(products.data ?? []) as Product[]) : [],
    stockAdjustments: inventoryReady ? (clean(adjustments.data ?? []) as StockAdjustment[]) : [],
    payments: paymentRows,
    reminders: (clean(reminders.data) ?? null) as ReminderSettings | null,
    audit: clean(audit.data ?? []) as AuditEntry[],
  };
}

/* ------------------------------ parties ------------------------------ */

export async function upsertCustomer(c: Customer) {
  must(await getSupabase().from("customers").upsert(c));
}

export async function upsertVendor(v: Vendor) {
  must(await getSupabase().from("vendors").upsert(v));
}

export async function setPartyActive(table: "customers" | "vendors", id: string, active: boolean) {
  must(await getSupabase().from(table).update({ active }).eq("id", id));
}

/* ------------------------------- invoices ------------------------------- */

function itemRows(invoiceId: string, items: Invoice["items"]) {
  return items.map((it, i) => ({
    invoice_id: invoiceId,
    line_no: i + 1,
    // Only sent when a product is picked, so invoices keep saving on a database
    // that hasn't had migration 002 yet.
    ...(it.product_id ? { product_id: it.product_id } : {}),
    description: it.description,
    hsn: it.hsn ?? null,
    qty: it.qty,
    rate: it.rate,
    discount_pct: it.discount_pct,
    gst_rate: it.gst_rate,
  }));
}

function invoiceHeader(inv: Invoice) {
  const { items: _items, ...header } = inv;
  void _items;
  return header;
}

/**
 * Saves a new invoice. With no number of its own, the next one is taken from
 * next_invoice_no(), which increments inside one statement, so two people
 * saving at once can never collide. Returns the number that was stored.
 */
export async function insertInvoice(inv: Invoice, takeNumber: boolean): Promise<string> {
  const sb = getSupabase();
  let invoice_no = inv.invoice_no;
  if (takeNumber) {
    invoice_no = must(await sb.rpc("next_invoice_no", { target_business: inv.business_id })) as string;
  }
  must(await sb.from("invoices").insert({ ...invoiceHeader(inv), invoice_no }));
  if (inv.items.length) must(await sb.from("invoice_items").insert(itemRows(inv.id, inv.items)));
  return invoice_no;
}

export async function updateInvoiceRow(inv: Invoice) {
  const sb = getSupabase();
  const { id, business_id: _b, created_at: _c, ...rest } = invoiceHeader(inv);
  void _b;
  void _c;
  must(await sb.from("invoices").update(rest).eq("id", id));
  must(await sb.from("invoice_items").delete().eq("invoice_id", id));
  if (inv.items.length) must(await sb.from("invoice_items").insert(itemRows(id, inv.items)));
}

export async function patchInvoice(id: string, patch: Partial<Pick<Invoice, "status" | "cancelled_reason">>) {
  must(await getSupabase().from("invoices").update(patch).eq("id", id));
}

/* --------------------------------- bills --------------------------------- */

function billItemRows(billId: string, items: BillItem[] = []) {
  return items
    .filter((it) => it.description.trim() || it.product_id)
    .map((it) => ({
      bill_id: billId,
      product_id: it.product_id ?? null,
      description: it.description.trim() || "Item",
      qty: it.qty,
    }));
}

export async function insertBill(b: Bill) {
  const { items, ...header } = b;
  must(await getSupabase().from("bills").insert(header));
  const rows = billItemRows(b.id, items);
  if (rows.length) must(await getSupabase().from("bill_items").insert(rows));
}

export async function updateBillRow(b: Bill) {
  const { id, business_id: _b, created_at: _c, items, ...rest } = b;
  void _b;
  void _c;
  const sb = getSupabase();
  must(await sb.from("bills").update(rest).eq("id", id));
  must(await sb.from("bill_items").delete().eq("bill_id", id));
  const rows = billItemRows(id, items);
  if (rows.length) must(await sb.from("bill_items").insert(rows));
}

export async function patchBill(id: string, patch: Partial<Pick<Bill, "status" | "cancelled_reason">>) {
  must(await getSupabase().from("bills").update(patch).eq("id", id));
}

/** Vendor invoice scan or PDF, stored privately under <business_id>/<bill_id>/<name>. */
export async function uploadBillAttachment(businessId: string, billId: string, file: File) {
  const sb = getSupabase();
  const safe = file.name.replace(/[^\w.\- ]+/g, "_");
  const path = `${businessId}/${billId}/${safe}`;
  const { error } = await sb.storage.from("bill-attachments").upload(path, file, { upsert: true });
  if (error) throw error;
  must(await sb.from("bills").update({ attachment_path: path, attachment_name: file.name }).eq("id", billId));
  return path;
}

export async function billAttachmentUrl(path: string) {
  const { data, error } = await getSupabase().storage.from("bill-attachments").createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}

/* -------------------------------- payments -------------------------------- */

export async function insertPayment(p: Payment, takeNumber: boolean, createdBy?: string): Promise<string> {
  const sb = getSupabase();
  let voucher_no = p.voucher_no;
  if (takeNumber) {
    voucher_no = must(
      await sb.rpc(p.direction === "in" ? "next_receipt_no" : "next_voucher_no", {
        target_business: p.business_id,
      })
    ) as string;
  }
  const { allocations, ...header } = p;
  must(await sb.from("payments").insert({ ...header, voucher_no, created_by: createdBy ?? null }));

  if (allocations.length) {
    const { error } = await sb.from("payment_allocations").insert(
      allocations.map((a) => ({
        payment_id: p.id,
        invoice_id: p.direction === "in" ? a.target_id : null,
        bill_id: p.direction === "out" ? a.target_id : null,
        amount: a.amount,
      }))
    );
    if (error) {
      // Best effort: take the half-saved payment back out (admins only, by RLS).
      await sb.from("payments").delete().eq("id", p.id);
      throw error;
    }
  }
  return voucher_no;
}

/** Edit a payment in place: header, then its allocations. The voucher number and id stay. */
export async function replacePayment(p: Payment) {
  const sb = getSupabase();
  const { allocations, id, business_id, voucher_no, created_at, ...fields } = p;
  void business_id; void voucher_no; void created_at;
  must(await sb.from("payments").update(fields).eq("id", id));
  must(await sb.from("payment_allocations").delete().eq("payment_id", id));
  if (allocations.length) {
    must(
      await sb.from("payment_allocations").insert(
        allocations.map((a) => ({
          payment_id: id,
          invoice_id: p.direction === "in" ? a.target_id : null,
          bill_id: p.direction === "out" ? a.target_id : null,
          amount: a.amount,
        }))
      )
    );
  }
}

/** Permanent delete (admins and platform admins only; enforced in migration 004). */
export async function deleteRecord(
  kind: "invoice" | "bill" | "customer" | "vendor" | "product",
  id: string
) {
  must(await getSupabase().rpc(`delete_${kind}`, { p_id: id }));
}

export async function adminDeleteBusiness(businessId: string) {
  must(await getSupabase().rpc("admin_delete_business", { p_business: businessId }));
}

export async function removePayment(id: string) {
  must(await getSupabase().from("payments").delete().eq("id", id));
}

/**
 * Logos and signatures are public (they print on invoices), stored under
 * <business_id>/. Every upload gets a fresh timestamped name, so nothing is
 * ever overwritten and no "upsert" (which needs extra SELECT/UPDATE rights) is used.
 */
async function uploadBrandImage(kind: "logo" | "signature", businessId: string, file: File) {
  const sb = getSupabase();
  const fromType = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "";
  const ext = fromType || (file.name.split(".").pop() ?? "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
  const path = `${businessId}/${kind}-${Date.now()}.${ext}`;
  const { error } = await sb.storage
    .from("business-logos")
    .upload(path, file, { upsert: false, contentType: file.type || undefined, cacheControl: "3600" });
  if (error) throw error;
  return sb.storage.from("business-logos").getPublicUrl(path).data.publicUrl;
}

export const uploadLogo = (businessId: string, file: File) => uploadBrandImage("logo", businessId, file);
export const uploadSignature = (businessId: string, file: File) => uploadBrandImage("signature", businessId, file);

/* ---------------------------- settings and team ---------------------------- */

export async function updateBusinessRow(id: string, patch: Partial<Business>) {
  // The invoice limit is changed only by a Nvoice administrator, never from here.
  const { id: _id, invoice_limit: _limit, ...rest } = patch;
  void _id;
  void _limit;
  must(await getSupabase().from("businesses").update(rest).eq("id", id));
}

export async function upsertReminderSettings(businessId: string, r: ReminderSettings) {
  must(await getSupabase().from("reminder_settings").upsert({ business_id: businessId, ...r }));
}

export async function insertUser(u: User) {
  must(await getSupabase().from("business_users").insert({ ...u, email: u.email.toLowerCase() }));
}

export async function updateUserRow(u: User) {
  const { id, business_id: _b, ...rest } = u;
  void _b;
  must(await getSupabase().from("business_users").update({ ...rest, email: rest.email.toLowerCase() }).eq("id", id));
}

export async function insertAudit(entry: AuditEntry, userId?: string) {
  must(await getSupabase().from("audit_log").insert({ ...entry, user_id: userId ?? null }));
}

/* -------------------------------- inventory -------------------------------- */

export async function upsertProduct(p: Product) {
  must(await getSupabase().from("products").upsert({ ...p, sku: p.sku || null, hsn: p.hsn || null }));
}

export async function insertStockAdjustment(a: StockAdjustment, createdBy?: string) {
  must(await getSupabase().from("stock_adjustments").insert({ ...a, created_by: createdBy ?? null }));
}

/* ----------------------------- platform administration ----------------------------- */

export interface AdminBusiness {
  id: string;
  business_name: string;
  owner_name: string;
  email?: string;
  mobile?: string;
  created_at: string;
  invoice_limit?: number | null;
  invoice_count: number;
  user_count: number;
  approval_status: ApprovalStatus;
  approval_note?: string | null;
  gstin?: string | null;
  state?: string | null;
}

export type ApprovalStatus = "pending" | "approved" | "rejected" | "suspended";

export interface AccountStatus {
  business_id: string;
  business_name: string;
  approval_status: ApprovalStatus;
  approval_note?: string | null;
}

/** The signed-in person's business and whether it has been approved yet. Null if migration 003 isn't applied. */
export async function fetchAccountStatus(): Promise<AccountStatus | null> {
  const { data, error } = await getSupabase().rpc("my_account_status");
  if (error || !Array.isArray(data) || data.length === 0) return null;
  return clean(data[0]) as AccountStatus;
}

export async function adminSetApproval(businessId: string, status: ApprovalStatus, note?: string) {
  must(await getSupabase().rpc("admin_set_approval", { p_business: businessId, p_status: status, p_note: note ?? null }));
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: User["role"];
  active: boolean;
}

/** True for the people who run Nvoice itself. Quietly false if migration 002 isn't applied. */
export async function isPlatformAdmin(): Promise<boolean> {
  const { data, error } = await getSupabase().rpc("is_platform_admin");
  if (error) return false;
  return data === true;
}

export async function adminListBusinesses(): Promise<AdminBusiness[]> {
  const rows = must(await getSupabase().rpc("admin_list_businesses")) as AdminBusiness[];
  return (clean(rows) ?? []).map((r) => ({
    ...r,
    invoice_count: Number(r.invoice_count),
    user_count: Number(r.user_count),
  }));
}

export async function adminSetInvoiceLimit(businessId: string, limit: number | null) {
  must(await getSupabase().rpc("admin_set_invoice_limit", { p_business: businessId, p_limit: limit }));
}

export async function adminListUsers(businessId: string): Promise<AdminUser[]> {
  return clean(must(await getSupabase().rpc("admin_list_users", { p_business: businessId })) as AdminUser[]);
}

export async function adminSetUserRole(userId: string, role: User["role"]) {
  must(await getSupabase().rpc("admin_set_user_role", { p_user: userId, p_role: role }));
}
