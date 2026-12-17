"use client";

/**
 * The app's data store, backed by Supabase.
 *
 * Pages read from this provider and call its actions; nothing else talks to
 * the database. The book is loaded once after sign-in. Each action updates
 * the screen immediately and then writes to Supabase through an ordered queue
 * (a payment can never be written before the invoice it settles). If a write
 * fails, the book is reloaded from the database so the screen always shows
 * what was really saved, and the error is shown in the banner.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
  Role,
  StockAdjustment,
  User,
  Vendor,
} from "./types";
import { can, type Permission } from "./permissions";
import { billTotals, invoiceTotals, r2 } from "./calc";
import { addDays, today } from "./format";
import { getSupabase } from "./supabase/client";
import * as db from "./supabase/queries";

interface State {
  business: Business;
  users: User[];
  customers: Customer[];
  vendors: Vendor[];
  invoices: Invoice[];
  bills: Bill[];
  payments: Payment[];
  reminders: ReminderSettings;
  audit: AuditEntry[];
  products: Product[];
  stockAdjustments: StockAdjustment[];
  sessionUserId: string | null;
  /** True for the people who run Nvoice itself (see migration 002). */
  isPlatformAdmin: boolean;
  dismissedNotifications: string[];
}

const DEFAULT_REMINDERS: ReminderSettings = {
  days_before: [7, 3],
  on_due_date: true,
  days_after: [1, 7, 15],
  channel_in_app: true,
  channel_email: true,
  channel_push: true,
  channel_whatsapp: false,
};

/** Placeholder shown only while nobody is signed in; pages never render it. */
const EMPTY_BUSINESS: Business = {
  id: "",
  business_name: "",
  owner_name: "",
  mobile: "",
  state: "",
  country: "India",
  fy_start: "",
  fy_end: "",
  invoice_prefix: "INV",
  next_invoice_no: 1,
  receipt_prefix: "RCPT",
  next_receipt_no: 1,
  voucher_prefix: "PV",
  next_voucher_no: 1,
};

function emptyState(): State {
  return {
    business: EMPTY_BUSINESS,
    users: [],
    customers: [],
    vendors: [],
    invoices: [],
    bills: [],
    payments: [],
    reminders: DEFAULT_REMINDERS,
    audit: [],
    products: [],
    stockAdjustments: [],
    sessionUserId: null,
    isPlatformAdmin: false,
    dismissedNotifications: [],
  };
}

const newId = () => crypto.randomUUID();
const DISMISSED_KEY = "billbook.dismissed";

export interface NewInvoiceInput {
  invoice_no?: string;
  invoice_date: string;
  due_date: string;
  customer_id: string;
  items: Invoice["items"];
  terms?: string;
  notes?: string;
  status: "draft" | "sent";
}

export interface NewBillInput {
  vendor_id: string;
  vendor_invoice_no: string;
  bill_date: string;
  due_date: string;
  description?: string;
  taxable_amount: number;
  gst_rate: number;
  attachment_name?: string;
  /** Stock received on this bill; only lines linked to a product change stock. */
  items?: BillItem[];
}

export interface NewProductInput {
  id?: string;
  name: string;
  sku?: string;
  hsn?: string;
  unit: string;
  sale_rate: number;
  purchase_rate: number;
  gst_rate: number;
  opening_stock: number;
  reorder_level: number;
}

export interface InvoiceQuota {
  /** Invoices created so far, drafts and cancelled included. */
  used: number;
  /** null = unlimited */
  limit: number | null;
  remaining: number | null;
  reached: boolean;
}

export interface NewPaymentInput {
  direction: "in" | "out";
  party_id: string;
  payment_date: string;
  amount: number;
  mode: Payment["mode"];
  reference?: string;
  remarks?: string;
  allocations: { target_id: string; amount: number }[];
  voucher_no?: string;
}

export interface RegisterInput {
  business_name: string;
  owner_name: string;
  mobile: string;
  email: string;
  password: string;
  state?: string;
  country?: string;
  fy_start?: string;
  fy_end?: string;
  gstin?: string;
  pan?: string;
  address?: string;
}

type Result = { ok: boolean; error?: string };

interface Ctx extends State {
  ready: boolean;
  /** Set while the signed-in business is waiting for, or was refused, approval. */
  gate: db.AccountStatus | null;
  /** Ask again whether the business has been approved. */
  recheckApproval: () => Promise<boolean>;
  currentUser: User | null;
  role: Role;
  allows: (p: Permission) => boolean;
  /** Writes still on their way to Supabase. */
  saving: boolean;
  /** The last write that failed, if any. */
  syncError: string | null;
  clearSyncError: () => void;
  reload: () => Promise<void>;

  login: (email: string, password: string) => Promise<Result>;
  /** For teammates an admin has added: set a password and join the business. */
  joinTeam: (email: string, password: string) => Promise<Result>;
  logout: () => Promise<void>;
  register: (input: RegisterInput) => Promise<Result>;
  changePassword: (password: string) => Promise<Result>;

  updateBusiness: (patch: Partial<Business>) => void;
  updateReminders: (patch: Partial<ReminderSettings>) => void;

  saveUser: (u: Omit<User, "business_id" | "id"> & { id?: string }) => Result;
  removeUser: (id: string) => Result;

  /** Free-trial allowance for this business. */
  invoiceQuota: InvoiceQuota;

  saveProduct: (p: NewProductInput) => Product;
  setProductActive: (id: string, active: boolean) => void;
  adjustStock: (input: { product_id: string; qty: number; reason?: string; adj_date?: string }) => void;

  saveCustomer: (c: Partial<Customer> & { name: string; mobile: string; state: string; id?: string }) => Customer;
  setCustomerActive: (id: string, active: boolean) => void;
  saveVendor: (v: Partial<Vendor> & { name: string; mobile: string; state: string; id?: string }) => Vendor;
  setVendorActive: (id: string, active: boolean) => void;

  nextInvoiceNo: () => string;
  createInvoice: (input: NewInvoiceInput) => Invoice;
  updateInvoice: (id: string, input: NewInvoiceInput) => void;
  markInvoiceSent: (id: string) => void;
  cancelInvoice: (id: string, reason: string) => void;

  createBill: (input: NewBillInput, file?: File | null) => Bill;
  updateBill: (id: string, input: NewBillInput, file?: File | null) => void;
  cancelBill: (id: string, reason: string) => void;

  nextVoucherNo: (direction: "in" | "out") => string;
  createPayment: (input: NewPaymentInput) => Payment;
  updatePayment: (id: string, input: Omit<NewPaymentInput, "voucher_no">) => void;
  deletePayment: (id: string, reason: string) => void;

  /** Permanently delete a record and everything that hangs off it. Admins only. */
  deleteRecord: (kind: "invoice" | "bill" | "customer" | "vendor" | "product", id: string) => void;

  dismissNotification: (key: string) => void;
}

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(emptyState);
  const stateRef = useRef<State>(state);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [gate, setGate] = useState<db.AccountStatus | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pendingRef = useRef(0);

  /** Apply a change synchronously, so back-to-back actions see each other. */
  const update = useCallback((fn: (prev: State) => State) => {
    const next = fn(stateRef.current);
    stateRef.current = next;
    setState(next);
    return next;
  }, []);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.sessionUserId) ?? null,
    [state.users, state.sessionUserId]
  );
  const role: Role = currentUser?.role ?? "viewer";
  const allows = useCallback((p: Permission) => can(role, p), [role]);

  /* --------------------------- loading the book --------------------------- */

  const loadBook = useCallback(async (): Promise<User | null> => {
    await db.claimInvite();
    const profile = await db.fetchProfile();
    if (!profile) {
      // Signed in, but the business isn't approved (yet): remember why.
      const status = await db.fetchAccountStatus();
      setGate(status && status.approval_status !== "approved" ? status : null);
      return null;
    }
    setGate(null);
    const book = await db.fetchBook(profile.business_id);
    let dismissed: string[] = [];
    try {
      dismissed = JSON.parse(localStorage.getItem(`${DISMISSED_KEY}.${profile.business_id}`) ?? "[]");
    } catch {
      /* ignore */
    }
    const platformAdmin = await db.isPlatformAdmin();
    update(() => ({
      ...book,
      reminders: book.reminders ?? DEFAULT_REMINDERS,
      sessionUserId: profile.id,
      isPlatformAdmin: platformAdmin,
      dismissedNotifications: dismissed,
    }));
    return profile;
  }, [update]);

  const reload = useCallback(async () => {
    try {
      if (!stateRef.current.sessionUserId) return;
      const book = await db.fetchBook(stateRef.current.business.id);
      update((prev) => ({ ...prev, ...book, reminders: book.reminders ?? DEFAULT_REMINDERS }));
    } catch (e) {
      setSyncError(db.explain(e));
    }
  }, [update]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (await db.hasSession()) await loadBook();
      } catch {
        /* an expired or invalid session just lands on the sign-in page */
      }
      if (!cancelled) setReady(true);
    })();

    const { data: sub } = getSupabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") update(() => emptyState());
    });

    // Pick up changes teammates made while this tab was in the background.
    const onVisible = () => {
      if (document.visibilityState === "visible" && pendingRef.current === 0) void reload();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadBook, reload, update]);

  /* ------------------------------ write queue ------------------------------ */

  const enqueue = useCallback(
    (job: () => Promise<void>) => {
      pendingRef.current += 1;
      setPending((n) => n + 1);
      queue.current = queue.current
        .then(job)
        .catch(async (e) => {
          setSyncError(db.explain(e));
          try {
            const book = await db.fetchBook(stateRef.current.business.id);
            update((prev) => ({ ...prev, ...book, reminders: book.reminders ?? DEFAULT_REMINDERS }));
          } catch {
            /* the banner already tells the user something failed */
          }
        })
        .finally(() => {
          pendingRef.current -= 1;
          setPending((n) => n - 1);
        });
    },
    [update]
  );

  /** Adds an audit entry to the screen and queues it for Supabase. */
  const audit = useCallback(
    (prev: State, action: string, entity: string, detail?: string): AuditEntry[] => {
      const user = prev.users.find((u) => u.id === prev.sessionUserId);
      const entry: AuditEntry = {
        id: newId(),
        business_id: prev.business.id,
        at: new Date().toISOString(),
        user_name: user?.name ?? "System",
        action,
        entity,
        detail,
      };
      enqueue(() => db.insertAudit(entry, user?.id));
      return [entry, ...prev.audit].slice(0, 200);
    },
    [enqueue]
  );

  const refreshBusiness = useCallback(async () => {
    const b = await db.fetchBusiness(stateRef.current.business.id);
    update((prev) => ({ ...prev, business: b }));
  }, [update]);

  /* --------------------------------- auth --------------------------------- */

  const login: Ctx["login"] = useCallback(
    async (email, password) => {
      try {
        await db.signIn(email.trim(), password);
        const profile = await loadBook();
        if (!profile) {
          if ((await db.fetchAccountStatus())?.approval_status !== undefined) return { ok: true };
          await db.signOut();
          return {
            ok: false,
            error:
              "This login isn't linked to a business yet. Open a business account, or ask your admin to add your email first.",
          };
        }
        return { ok: true };
      } catch (e) {
        const msg = (e as { message?: string }).message ?? "";
        if (/invalid login/i.test(msg)) return { ok: false, error: "Incorrect email or password." };
        return { ok: false, error: db.explain(e) };
      }
    },
    [loadBook]
  );

  const recheckApproval: Ctx["recheckApproval"] = useCallback(async () => {
    try {
      return Boolean(await loadBook());
    } catch {
      return false;
    }
  }, [loadBook]);

  const joinTeam: Ctx["joinTeam"] = useCallback(
    async (email, password) => {
      try {
        const hasSession = await db.signUp(email.trim(), password);
        if (!hasSession) {
          // Account may already exist — try signing in with the password given.
          await db.signIn(email.trim(), password);
        }
        const profile = await loadBook();
        if (!profile) {
          await db.signOut();
          return {
            ok: false,
            error: "No invitation found for this email. Ask your admin to add you under Settings, Users.",
          };
        }
        return { ok: true };
      } catch (e) {
        return { ok: false, error: db.explain(e) };
      }
    },
    [loadBook]
  );

  const logout: Ctx["logout"] = useCallback(async () => {
    try {
      await db.signOut();
    } finally {
      setGate(null);
      update(() => emptyState());
    }
  }, [update]);

  const register: Ctx["register"] = useCallback(
    async (input) => {
      try {
        const year =
          new Date().getMonth() + 1 >= 4 ? new Date().getFullYear() : new Date().getFullYear() - 1;
        let signedIn = false;
        try {
          signedIn = await db.signUp(input.email.trim(), input.password);
        } catch (e) {
          // A login left over from an earlier attempt that never created its business:
          // sign in with the same password and finish the job instead of failing.
          if (!/already registered/i.test((e as { message?: string }).message ?? "")) throw e;
          await db.signIn(input.email.trim(), input.password);
          signedIn = true;
        }
        if (!signedIn) {
          return {
            ok: false,
            error: "Check your inbox to confirm your email address, then sign in.",
          };
        }
        if ((await db.fetchProfile()) || (await db.fetchAccountStatus())) {
          await loadBook();
          return { ok: true };
        }
        await db.registerBusiness({
          business_name: input.business_name.trim(),
          owner_name: input.owner_name.trim(),
          mobile: input.mobile.trim(),
          email: input.email.trim(),
          state: input.state ?? "Gujarat",
          country: input.country ?? "India",
          fy_start: input.fy_start ?? `${year}-04-01`,
          fy_end: input.fy_end ?? `${year + 1}-03-31`,
          gstin: input.gstin?.trim().toUpperCase(),
          pan: input.pan?.trim().toUpperCase(),
          address: input.address?.trim(),
        });
        const profile = await loadBook();
        if (!profile && !(await db.fetchAccountStatus()))
          return { ok: false, error: "Account created, but the business could not be loaded. Try signing in." };
        return { ok: true };
      } catch (e) {
        const msg = (e as { message?: string }).message ?? "";
        if (/invalid login/i.test(msg))
          return { ok: false, error: "An account already exists for this email with a different password. Sign in instead." };
        return { ok: false, error: db.explain(e) };
      }
    },
    [loadBook]
  );

  const changePassword: Ctx["changePassword"] = useCallback(async (password) => {
    try {
      await db.changePassword(password);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: db.explain(e) };
    }
  }, []);

  /* -------------------------------- settings -------------------------------- */

  const updateBusiness: Ctx["updateBusiness"] = useCallback(
    (patch) => {
      const next = update((prev) => ({
        ...prev,
        business: { ...prev.business, ...patch },
        audit: audit(prev, "Updated business profile", prev.business.business_name),
      }));
      enqueue(() => db.updateBusinessRow(next.business.id, patch));
    },
    [audit, enqueue, update]
  );

  const updateReminders: Ctx["updateReminders"] = useCallback(
    (patch) => {
      const next = update((prev) => ({
        ...prev,
        reminders: { ...prev.reminders, ...patch },
        audit: audit(prev, "Updated reminder settings", "Reminders"),
      }));
      enqueue(() => db.upsertReminderSettings(next.business.id, next.reminders));
    },
    [audit, enqueue, update]
  );

  /** Would this change leave the business with no active admin? */
  const leavesNoAdmin = (users: User[], id: string, role: Role, active: boolean) =>
    !users.some((u) => u.id !== id && u.role === "admin" && u.active) && !(role === "admin" && active);

  const saveUser: Ctx["saveUser"] = useCallback(
    (u) => {
      const prev = stateRef.current;
      const existing = u.id ? prev.users.find((x) => x.id === u.id) : undefined;
      if (existing && existing.role === "admin" && existing.active && leavesNoAdmin(prev.users, existing.id, u.role, u.active)) {
        return {
          ok: false,
          error: "This is the only admin. Make another person an admin first, then change this role.",
        };
      }
      const record: User = existing
        ? { ...existing, ...u, id: existing.id, business_id: prev.business.id }
        : { ...u, id: newId(), business_id: prev.business.id };
      update((p) => ({
        ...p,
        users: existing ? p.users.map((x) => (x.id === record.id ? record : x)) : [...p.users, record],
        audit: audit(p, existing ? "Updated user" : "Added user", u.name, `Role: ${u.role}`),
      }));
      enqueue(() => (existing ? db.updateUserRow(record) : db.insertUser(record)));
      return { ok: true };
    },
    [audit, enqueue, update]
  );

  const removeUser: Ctx["removeUser"] = useCallback(
    (id) => {
      const user = stateRef.current.users.find((u) => u.id === id);
      if (!user) return { ok: false, error: "User not found." };
      if (user.role === "admin" && user.active && leavesNoAdmin(stateRef.current.users, id, user.role, false)) {
        return { ok: false, error: "This is the only admin. Make another person an admin first." };
      }
      const record = { ...user, active: false };
      update((p) => ({
        ...p,
        users: p.users.map((u) => (u.id === id ? record : u)),
        audit: audit(p, "Deactivated user", user.name),
      }));
      enqueue(() => db.updateUserRow(record));
      return { ok: true };
    },
    [audit, enqueue, update]
  );

  /* ------------------------------ free-trial limit ------------------------------ */

  const invoiceQuota = useMemo<InvoiceQuota>(() => {
    const limit = state.business.invoice_limit ?? null;
    const used = state.invoices.length;
    return {
      used,
      limit,
      remaining: limit === null ? null : Math.max(limit - used, 0),
      reached: limit !== null && used >= limit,
    };
  }, [state.business.invoice_limit, state.invoices.length]);

  /* -------------------------------- inventory -------------------------------- */

  const saveProduct: Ctx["saveProduct"] = useCallback(
    (input) => {
      const prev = stateRef.current;
      const existing = input.id ? prev.products.find((x) => x.id === input.id) : undefined;
      const saved: Product = {
        id: existing?.id ?? newId(),
        business_id: prev.business.id,
        name: input.name.trim(),
        sku: input.sku?.trim() || undefined,
        hsn: input.hsn?.trim() || undefined,
        unit: input.unit,
        sale_rate: r2(input.sale_rate),
        purchase_rate: r2(input.purchase_rate),
        gst_rate: input.gst_rate,
        opening_stock: input.opening_stock,
        reorder_level: input.reorder_level,
        active: existing?.active ?? true,
        created_at: existing?.created_at ?? new Date().toISOString(),
      };
      update((p) => ({
        ...p,
        products: existing ? p.products.map((x) => (x.id === saved.id ? saved : x)) : [...p.products, saved],
        audit: audit(p, existing ? "Updated product" : "Added product", saved.name),
      }));
      enqueue(() => db.upsertProduct(saved));
      return saved;
    },
    [audit, enqueue, update]
  );

  const setProductActive: Ctx["setProductActive"] = useCallback(
    (id, active) => {
      const existing = stateRef.current.products.find((x) => x.id === id);
      if (!existing) return;
      const next = { ...existing, active };
      update((p) => ({
        ...p,
        products: p.products.map((x) => (x.id === id ? next : x)),
        audit: audit(p, active ? "Reactivated product" : "Deactivated product", existing.name),
      }));
      enqueue(() => db.upsertProduct(next));
    },
    [audit, enqueue, update]
  );

  const adjustStock: Ctx["adjustStock"] = useCallback(
    (input) => {
      const prev = stateRef.current;
      const product = prev.products.find((x) => x.id === input.product_id);
      if (!product || !input.qty) return;
      const entry: StockAdjustment = {
        id: newId(),
        business_id: prev.business.id,
        product_id: input.product_id,
        adj_date: input.adj_date ?? today(),
        qty: input.qty,
        reason: input.reason?.trim() || undefined,
        created_at: new Date().toISOString(),
      };
      update((p) => ({
        ...p,
        stockAdjustments: [entry, ...p.stockAdjustments],
        audit: audit(p, "Adjusted stock", product.name, `${input.qty > 0 ? "+" : ""}${input.qty} ${product.unit}`),
      }));
      enqueue(() => db.insertStockAdjustment(entry, prev.sessionUserId ?? undefined));
    },
    [audit, enqueue, update]
  );

  /* ------------------------------- customers ------------------------------- */

  const saveCustomer: Ctx["saveCustomer"] = useCallback(
    (c) => {
      const prev = stateRef.current;
      const existing = c.id ? prev.customers.find((x) => x.id === c.id) : undefined;
      const saved: Customer = existing
        ? ({ ...existing, ...c } as Customer)
        : {
            id: newId(),
            business_id: prev.business.id,
            name: c.name,
            contact_person: c.contact_person,
            mobile: c.mobile,
            email: c.email,
            billing_address: c.billing_address,
            gstin: c.gstin,
            state: c.state,
            opening_balance: c.opening_balance ?? 0,
            payment_terms_days: c.payment_terms_days ?? 30,
            reminders_enabled: c.reminders_enabled ?? true,
            active: true,
            created_at: new Date().toISOString(),
          };
      update((p) => ({
        ...p,
        customers: existing ? p.customers.map((x) => (x.id === saved.id ? saved : x)) : [...p.customers, saved],
        audit: audit(p, existing ? "Updated customer" : "Added customer", saved.name),
      }));
      enqueue(() => db.upsertCustomer(saved));
      return saved;
    },
    [audit, enqueue, update]
  );

  const setCustomerActive: Ctx["setCustomerActive"] = useCallback(
    (id, active) => {
      const c = stateRef.current.customers.find((x) => x.id === id);
      update((p) => ({
        ...p,
        customers: p.customers.map((x) => (x.id === id ? { ...x, active } : x)),
        audit: audit(p, active ? "Reactivated customer" : "Deactivated customer", c?.name ?? id),
      }));
      enqueue(() => db.setPartyActive("customers", id, active));
    },
    [audit, enqueue, update]
  );

  const saveVendor: Ctx["saveVendor"] = useCallback(
    (v) => {
      const prev = stateRef.current;
      const existing = v.id ? prev.vendors.find((x) => x.id === v.id) : undefined;
      const saved: Vendor = existing
        ? ({ ...existing, ...v } as Vendor)
        : {
            id: newId(),
            business_id: prev.business.id,
            name: v.name,
            contact_person: v.contact_person,
            mobile: v.mobile,
            email: v.email,
            address: v.address,
            gstin: v.gstin,
            state: v.state,
            opening_balance: v.opening_balance ?? 0,
            payment_terms_days: v.payment_terms_days ?? 30,
            bank_details: v.bank_details,
            reminders_enabled: v.reminders_enabled ?? true,
            active: true,
            created_at: new Date().toISOString(),
          };
      update((p) => ({
        ...p,
        vendors: existing ? p.vendors.map((x) => (x.id === saved.id ? saved : x)) : [...p.vendors, saved],
        audit: audit(p, existing ? "Updated vendor" : "Added vendor", saved.name),
      }));
      enqueue(() => db.upsertVendor(saved));
      return saved;
    },
    [audit, enqueue, update]
  );

  const setVendorActive: Ctx["setVendorActive"] = useCallback(
    (id, active) => {
      const v = stateRef.current.vendors.find((x) => x.id === id);
      update((p) => ({
        ...p,
        vendors: p.vendors.map((x) => (x.id === id ? { ...x, active } : x)),
        audit: audit(p, active ? "Reactivated vendor" : "Deactivated vendor", v?.name ?? id),
      }));
      enqueue(() => db.setPartyActive("vendors", id, active));
    },
    [audit, enqueue, update]
  );

  /* -------------------------------- invoices -------------------------------- */

  const nextInvoiceNo = useCallback(
    () => `${state.business.invoice_prefix}-${String(state.business.next_invoice_no).padStart(4, "0")}`,
    [state.business]
  );

  const buildInvoice = (prev: State, input: NewInvoiceInput, existing?: Invoice): Invoice => {
    const customer = prev.customers.find((c) => c.id === input.customer_id);
    const isIgst = !!customer && customer.state !== prev.business.state;
    const t = invoiceTotals(input.items, isIgst);
    const now = new Date().toISOString();
    return {
      id: existing?.id ?? newId(),
      business_id: prev.business.id,
      invoice_no:
        existing?.invoice_no ??
        input.invoice_no ??
        `${prev.business.invoice_prefix}-${String(prev.business.next_invoice_no).padStart(4, "0")}`,
      invoice_date: input.invoice_date,
      due_date: input.due_date,
      customer_id: input.customer_id,
      items: input.items.map((it) => ({ ...it, id: it.id || newId() })),
      is_igst: isIgst,
      taxable_amount: t.taxable_amount,
      cgst: t.cgst,
      sgst: t.sgst,
      igst: t.igst,
      round_off: t.round_off,
      grand_total: t.grand_total,
      terms: input.terms,
      notes: input.notes,
      status: input.status,
      cancelled_reason: existing?.cancelled_reason,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
  };

  const createInvoice: Ctx["createInvoice"] = useCallback(
    (input) => {
      const prev = stateRef.current;
      const created = buildInvoice(prev, input);
      const takeNumber = !input.invoice_no;
      update((p) => ({
        ...p,
        invoices: [...p.invoices, created],
        business: takeNumber ? { ...p.business, next_invoice_no: p.business.next_invoice_no + 1 } : p.business,
        audit: audit(
          p,
          input.status === "draft" ? "Saved invoice draft" : "Created invoice",
          created.invoice_no,
          p.customers.find((c) => c.id === input.customer_id)?.name
        ),
      }));
      enqueue(async () => {
        const stored = await db.insertInvoice(created, takeNumber);
        if (stored !== created.invoice_no) {
          // Someone else took that number first; show the one actually stored.
          update((p) => ({
            ...p,
            invoices: p.invoices.map((i) => (i.id === created.id ? { ...i, invoice_no: stored } : i)),
          }));
        }
        if (takeNumber) await refreshBusiness();
      });
      return created;
    },
    [audit, enqueue, refreshBusiness, update]
  );

  const updateInvoice: Ctx["updateInvoice"] = useCallback(
    (id, input) => {
      const existing = stateRef.current.invoices.find((i) => i.id === id);
      if (!existing) return;
      const next = buildInvoice(stateRef.current, input, existing);
      update((p) => ({
        ...p,
        invoices: p.invoices.map((i) => (i.id === id ? next : i)),
        audit: audit(p, "Edited invoice", existing.invoice_no),
      }));
      enqueue(() => db.updateInvoiceRow(next));
    },
    [audit, enqueue, update]
  );

  const markInvoiceSent: Ctx["markInvoiceSent"] = useCallback(
    (id) => {
      const existing = stateRef.current.invoices.find((i) => i.id === id);
      if (!existing) return;
      update((p) => ({
        ...p,
        invoices: p.invoices.map((i) => (i.id === id ? { ...i, status: "sent", updated_at: new Date().toISOString() } : i)),
        audit: audit(p, "Marked invoice as sent", existing.invoice_no),
      }));
      enqueue(() => db.patchInvoice(id, { status: "sent" }));
    },
    [audit, enqueue, update]
  );

  const cancelInvoice: Ctx["cancelInvoice"] = useCallback(
    (id, reason) => {
      const existing = stateRef.current.invoices.find((i) => i.id === id);
      if (!existing) return;
      update((p) => ({
        ...p,
        invoices: p.invoices.map((i) =>
          i.id === id ? { ...i, status: "cancelled", cancelled_reason: reason, updated_at: new Date().toISOString() } : i
        ),
        audit: audit(p, "Cancelled invoice", existing.invoice_no, `Reason: ${reason}`),
      }));
      enqueue(() => db.patchInvoice(id, { status: "cancelled", cancelled_reason: reason }));
    },
    [audit, enqueue, update]
  );

  /* --------------------------------- bills --------------------------------- */

  const createBill: Ctx["createBill"] = useCallback(
    (input, file) => {
      const prev = stateRef.current;
      const t = billTotals(input.taxable_amount, input.gst_rate);
      const created: Bill = {
        id: newId(),
        business_id: prev.business.id,
        vendor_id: input.vendor_id,
        vendor_invoice_no: input.vendor_invoice_no,
        bill_date: input.bill_date,
        due_date: input.due_date,
        description: input.description,
        taxable_amount: r2(input.taxable_amount),
        gst_rate: input.gst_rate,
        gst_amount: t.gst_amount,
        total_amount: t.total_amount,
        attachment_name: file ? file.name : undefined,
        items: (input.items ?? []).map((it) => ({ ...it, id: it.id || newId() })),
        status: "unpaid",
        created_at: new Date().toISOString(),
      };
      update((p) => ({
        ...p,
        bills: [...p.bills, created],
        audit: audit(p, "Recorded purchase bill", input.vendor_invoice_no, p.vendors.find((v) => v.id === input.vendor_id)?.name),
      }));
      enqueue(async () => {
        await db.insertBill(created);
        if (file) {
          const path = await db.uploadBillAttachment(created.business_id, created.id, file);
          update((p) => ({
            ...p,
            bills: p.bills.map((b) => (b.id === created.id ? { ...b, attachment_path: path } : b)),
          }));
        }
      });
      return created;
    },
    [audit, enqueue, update]
  );

  const updateBill: Ctx["updateBill"] = useCallback(
    (id, input, file) => {
      const existing = stateRef.current.bills.find((b) => b.id === id);
      if (!existing) return;
      const t = billTotals(input.taxable_amount, input.gst_rate);
      const next: Bill = {
        ...existing,
        vendor_id: input.vendor_id,
        vendor_invoice_no: input.vendor_invoice_no,
        bill_date: input.bill_date,
        due_date: input.due_date,
        description: input.description,
        taxable_amount: r2(input.taxable_amount),
        gst_rate: input.gst_rate,
        gst_amount: t.gst_amount,
        total_amount: t.total_amount,
        attachment_name: file ? file.name : input.attachment_name,
        attachment_path: input.attachment_name ? existing.attachment_path : undefined,
        items: (input.items ?? existing.items ?? []).map((it) => ({ ...it, id: it.id || newId() })),
      };
      update((p) => ({
        ...p,
        bills: p.bills.map((b) => (b.id === id ? next : b)),
        audit: audit(p, "Edited purchase bill", existing.vendor_invoice_no),
      }));
      enqueue(async () => {
        await db.updateBillRow(next);
        if (file) await db.uploadBillAttachment(next.business_id, id, file);
      });
    },
    [audit, enqueue, update]
  );

  const cancelBill: Ctx["cancelBill"] = useCallback(
    (id, reason) => {
      const existing = stateRef.current.bills.find((b) => b.id === id);
      if (!existing) return;
      update((p) => ({
        ...p,
        bills: p.bills.map((b) => (b.id === id ? { ...b, status: "cancelled", cancelled_reason: reason } : b)),
        audit: audit(p, "Cancelled purchase bill", existing.vendor_invoice_no, `Reason: ${reason}`),
      }));
      enqueue(() => db.patchBill(id, { status: "cancelled", cancelled_reason: reason }));
    },
    [audit, enqueue, update]
  );

  /* -------------------------------- payments -------------------------------- */

  const nextVoucherNo = useCallback(
    (direction: "in" | "out") =>
      direction === "in"
        ? `${state.business.receipt_prefix}-${String(state.business.next_receipt_no).padStart(4, "0")}`
        : `${state.business.voucher_prefix}-${String(state.business.next_voucher_no).padStart(4, "0")}`,
    [state.business]
  );

  const createPayment: Ctx["createPayment"] = useCallback(
    (input) => {
      const prev = stateRef.current;
      const takeNumber = !input.voucher_no;
      const voucher_no =
        input.voucher_no ??
        (input.direction === "in"
          ? `${prev.business.receipt_prefix}-${String(prev.business.next_receipt_no).padStart(4, "0")}`
          : `${prev.business.voucher_prefix}-${String(prev.business.next_voucher_no).padStart(4, "0")}`);
      const created: Payment = {
        id: newId(),
        business_id: prev.business.id,
        direction: input.direction,
        party_id: input.party_id,
        voucher_no,
        payment_date: input.payment_date,
        amount: r2(input.amount),
        mode: input.mode,
        reference: input.reference,
        remarks: input.remarks,
        allocations: input.allocations.filter((a) => a.amount > 0).map((a) => ({ ...a, amount: r2(a.amount) })),
        created_at: new Date().toISOString(),
      };
      const party =
        input.direction === "in"
          ? prev.customers.find((c) => c.id === input.party_id)?.name
          : prev.vendors.find((v) => v.id === input.party_id)?.name;
      update((p) => ({
        ...p,
        payments: [...p.payments, created],
        business: !takeNumber
          ? p.business
          : input.direction === "in"
          ? { ...p.business, next_receipt_no: p.business.next_receipt_no + 1 }
          : { ...p.business, next_voucher_no: p.business.next_voucher_no + 1 },
        audit: audit(
          p,
          input.direction === "in" ? "Recorded receipt" : "Recorded vendor payment",
          voucher_no,
          `${party ?? ""} — ${input.amount}`
        ),
      }));
      enqueue(async () => {
        const stored = await db.insertPayment(created, takeNumber, prev.sessionUserId ?? undefined);
        if (stored !== created.voucher_no) {
          update((p) => ({
            ...p,
            payments: p.payments.map((x) => (x.id === created.id ? { ...x, voucher_no: stored } : x)),
          }));
        }
        if (takeNumber) await refreshBusiness();
      });
      return created;
    },
    [audit, enqueue, refreshBusiness, update]
  );

  const updatePayment: Ctx["updatePayment"] = useCallback(
    (id, input) => {
      const existing = stateRef.current.payments.find((x) => x.id === id);
      if (!existing) return;
      const next: Payment = {
        ...existing,
        party_id: input.party_id,
        payment_date: input.payment_date,
        amount: r2(input.amount),
        mode: input.mode,
        reference: input.reference,
        remarks: input.remarks,
        allocations: input.allocations.filter((a) => a.amount > 0).map((a) => ({ ...a, amount: r2(a.amount) })),
      };
      update((p) => ({
        ...p,
        payments: p.payments.map((x) => (x.id === id ? next : x)),
        audit: audit(p, "Edited payment entry", existing.voucher_no, `${existing.amount} → ${next.amount}`),
      }));
      enqueue(() => db.replacePayment(next));
    },
    [audit, enqueue, update]
  );

  const deletePayment: Ctx["deletePayment"] = useCallback(
    (id, reason) => {
      const existing = stateRef.current.payments.find((p) => p.id === id);
      if (!existing) return;
      update((p) => ({
        ...p,
        payments: p.payments.filter((x) => x.id !== id),
        audit: audit(p, "Deleted payment entry", existing.voucher_no, `Reason: ${reason}`),
      }));
      enqueue(() => db.removePayment(id));
    },
    [audit, enqueue, update]
  );

  const deleteRecord: Ctx["deleteRecord"] = useCallback(
    (kind, id) => {
      let label = "";
      update((p) => {
        const dropAllocs = (pay: Payment, gone: (a: Payment["allocations"][number]) => boolean) => ({
          ...pay,
          allocations: pay.allocations.filter((a) => !gone(a)),
        });
        if (kind === "invoice") {
          label = p.invoices.find((x) => x.id === id)?.invoice_no ?? "";
          return {
            ...p,
            invoices: p.invoices.filter((x) => x.id !== id),
            payments: p.payments.map((pay) => dropAllocs(pay, (a) => a.target_id === id)),
          };
        }
        if (kind === "bill") {
          label = p.bills.find((x) => x.id === id)?.vendor_invoice_no ?? "";
          return {
            ...p,
            bills: p.bills.filter((x) => x.id !== id),
            payments: p.payments.map((pay) => dropAllocs(pay, (a) => a.target_id === id)),
          };
        }
        if (kind === "customer") {
          label = p.customers.find((x) => x.id === id)?.name ?? "";
          return {
            ...p,
            customers: p.customers.filter((x) => x.id !== id),
            invoices: p.invoices.filter((x) => x.customer_id !== id),
            payments: p.payments.filter((x) => !(x.direction === "in" && x.party_id === id)),
          };
        }
        if (kind === "vendor") {
          label = p.vendors.find((x) => x.id === id)?.name ?? "";
          return {
            ...p,
            vendors: p.vendors.filter((x) => x.id !== id),
            bills: p.bills.filter((x) => x.vendor_id !== id),
            payments: p.payments.filter((x) => !(x.direction === "out" && x.party_id === id)),
          };
        }
        label = p.products.find((x) => x.id === id)?.name ?? "";
        return {
          ...p,
          products: p.products.filter((x) => x.id !== id),
          stockAdjustments: p.stockAdjustments.filter((x) => x.product_id !== id),
        };
      });
      update((p) => ({ ...p, audit: audit(p, `Deleted ${kind}`, label || id) }));
      enqueue(() => db.deleteRecord(kind, id));
    },
    [audit, enqueue, update]
  );

  const dismissNotification: Ctx["dismissNotification"] = useCallback(
    (key) => {
      const next = update((p) => ({ ...p, dismissedNotifications: [...p.dismissedNotifications, key] }));
      try {
        localStorage.setItem(`${DISMISSED_KEY}.${next.business.id}`, JSON.stringify(next.dismissedNotifications));
      } catch {
        /* storage unavailable — the dismissal lasts for this visit only */
      }
    },
    [update]
  );

  const value: Ctx = {
    ...state,
    ready,
    gate,
    recheckApproval,
    currentUser,
    role,
    allows,
    saving: pending > 0,
    syncError,
    clearSyncError: () => setSyncError(null),
    reload,
    login,
    joinTeam,
    logout,
    register,
    changePassword,
    updateBusiness,
    updateReminders,
    saveUser,
    removeUser,
    invoiceQuota,
    saveProduct,
    setProductActive,
    adjustStock,
    saveCustomer,
    setCustomerActive,
    saveVendor,
    setVendorActive,
    nextInvoiceNo,
    createInvoice,
    updateInvoice,
    markInvoiceSent,
    cancelInvoice,
    createBill,
    updateBill,
    cancelBill,
    nextVoucherNo,
    createPayment,
    updatePayment,
    deletePayment,
    deleteRecord,
    dismissNotification,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Ctx {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}

/** Convenience helpers used by several pages. */
export function dueDateFor(dateISO: string, termsDays: number): string {
  return addDays(dateISO || today(), termsDays);
}
