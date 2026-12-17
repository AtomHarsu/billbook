"use client";

import RowActions from "@/components/RowActions";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { stockLevels, fmtQty } from "@/lib/inventory";
import { inr, inrShort } from "@/lib/format";
import { downloadCSV } from "@/lib/export";
import { GST_RATES, UNITS } from "@/lib/constants";
import {
  Card,
  EmptyState,
  Field,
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
import { IconChevron, IconDownload, IconPlus } from "@/components/icons";
import type { Product } from "@/lib/types";

type Filter = "all" | "low" | "out" | "inactive";

const EMPTY = {
  name: "",
  sku: "",
  hsn: "",
  unit: "Nos",
  sale_rate: "",
  purchase_rate: "",
  gst_rate: 18,
  opening_stock: "",
  reorder_level: "",
};

export default function InventoryPage() {
  const store = useStore();
  const { toast, toastNode } = useToast();
  const canManage = store.allows("inventory.manage");

  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<Product | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY });
  const [formError, setFormError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [adj, setAdj] = useState({ mode: "add" as "add" | "remove" | "set", qty: "", reason: "" });
  const [adjError, setAdjError] = useState<string | null>(null);

  const levels = useMemo(
    () =>
      stockLevels({
        products: store.products,
        invoices: store.invoices,
        bills: store.bills,
        stockAdjustments: store.stockAdjustments,
      }),
    [store.products, store.invoices, store.bills, store.stockAdjustments]
  );

  const active = levels.filter((l) => l.product.active);
  const summary = {
    count: active.length,
    value: active.reduce((s, l) => s + l.value, 0),
    low: active.filter((l) => l.low).length,
    out: active.filter((l) => l.out).length,
  };

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return levels
      .filter((l) => {
        if (filter === "inactive") return !l.product.active;
        if (!l.product.active) return false;
        if (filter === "low") return l.low;
        if (filter === "out") return l.out;
        return true;
      })
      .filter(
        (l) =>
          !term ||
          [l.product.name, l.product.sku, l.product.hsn].filter(Boolean).some((v) => String(v).toLowerCase().includes(term))
      )
      .sort((a, b) => a.product.name.localeCompare(b.product.name));
  }, [levels, q, filter]);

  function startAdd() {
    setEditing(null);
    setForm({ ...EMPTY });
    setFormError(null);
    setOpen(true);
  }
  function startEdit(p: Product) {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku ?? "",
      hsn: p.hsn ?? "",
      unit: p.unit,
      sale_rate: String(p.sale_rate || ""),
      purchase_rate: String(p.purchase_rate || ""),
      gst_rate: p.gst_rate,
      opening_stock: String(p.opening_stock || ""),
      reorder_level: String(p.reorder_level || ""),
    });
    setFormError(null);
    setOpen(true);
  }

  function saveProduct() {
    const name = form.name.trim();
    if (name.length < 2) return setFormError("Enter the product name.");
    const sku = form.sku.trim().toLowerCase();
    if (sku && store.products.some((p) => p.id !== editing?.id && p.sku?.toLowerCase() === sku)) {
      return setFormError("Another product already uses this SKU / code.");
    }
    const opening = Number(form.opening_stock) || 0;
    if (opening < 0) return setFormError("Opening stock can't be negative. Use a stock adjustment to remove stock.");
    store.saveProduct({
      id: editing?.id,
      name,
      sku: form.sku,
      hsn: form.hsn,
      unit: form.unit,
      sale_rate: Number(form.sale_rate) || 0,
      purchase_rate: Number(form.purchase_rate) || 0,
      gst_rate: form.gst_rate,
      opening_stock: opening,
      reorder_level: Number(form.reorder_level) || 0,
    });
    setOpen(false);
    toast(editing ? "Product updated" : "Product added");
  }

  function applyAdjustment() {
    if (!adjusting) return;
    const level = levels.find((l) => l.product.id === adjusting.id);
    const entered = Number(adj.qty);
    if (!Number.isFinite(entered) || (adj.mode !== "set" && entered <= 0) || (adj.mode === "set" && entered < 0) || adj.qty === "") {
      return setAdjError("Enter a quantity.");
    }
    const delta = adj.mode === "add" ? entered : adj.mode === "remove" ? -entered : entered - (level?.onHand ?? 0);
    if (!delta) return setAdjError("Stock is already at that quantity.");
    store.adjustStock({ product_id: adjusting.id, qty: Math.round(delta * 1000) / 1000, reason: adj.reason || (adj.mode === "set" ? "Stock count" : undefined) });
    setAdjusting(null);
    toast("Stock updated");
  }

  function exportCSV() {
    downloadCSV(
      "inventory",
      ["Product", "SKU", "HSN", "Unit", "Opening", "Purchased", "Adjusted", "Sold", "On hand", "Reorder level", "Purchase rate", "Stock value"],
      filtered.map((l) => [
        l.product.name, l.product.sku ?? "", l.product.hsn ?? "", l.product.unit, l.opening, l.purchased,
        l.adjusted, l.sold, l.onHand, l.product.reorder_level, l.product.purchase_rate.toFixed(2), l.value.toFixed(2),
      ])
    );
  }

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Products and stock on hand. Sales invoices reduce stock, purchase bills add to it."
        actions={
          <>
            <button className="btn btn-secondary btn-sm sm:min-h-[44px] sm:text-sm" onClick={exportCSV}>
              <IconDownload className="w-4 h-4" />
              Export
            </button>
            {canManage && (
              <button className="btn btn-primary btn-sm sm:min-h-[44px] sm:text-sm" onClick={startAdd}>
                <IconPlus className="w-4 h-4" />
                Add product
              </button>
            )}
          </>
        }
      />

      <StatStrip
        className="mb-5"
        items={[
          { label: "Products", value: String(summary.count) },
          { label: "Stock value", value: inrShort(summary.value), hint: "at purchase rate", tone: "brand" },
          { label: "Running low", value: String(summary.low), tone: summary.low ? "warn" : "default" },
          { label: "Out of stock", value: String(summary.out), tone: summary.out ? "bad" : "default" },
        ]}
      />

      <div className="grid sm:grid-cols-[1fr,200px] gap-3 mb-4">
        <SearchInput value={q} onChange={setQ} placeholder="Search product, SKU or HSN…" />
        <Select value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">All products</option>
          <option value="low">Running low</option>
          <option value="out">Out of stock</option>
          <option value="inactive">Inactive</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            title={store.products.length === 0 ? "No products yet" : "No products match"}
            body={
              store.products.length === 0
                ? "Add what you sell. Pick products on an invoice and stock is reduced automatically; record stock received on a purchase bill and it goes up."
                : "Try a different search or filter."
            }
            action={
              canManage && store.products.length === 0 ? (
                <button className="btn btn-primary" onClick={startAdd}>
                  <IconPlus className="w-4 h-4" /> Add your first product
                </button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Card padded={false}>
          <div className="px-5 pb-4 pt-3">
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Product</Th>
                    <Th>SKU / HSN</Th>
                    <Th right>Sale rate</Th>
                    <Th right>On hand</Th>
                    <Th right>Stock value</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((l) => (
                    <tr key={l.product.id} className="hover:bg-canvas/60">
                      <Td>
                        <Link href={`/inventory/${l.product.id}`} className="font-medium text-ink hover:text-bottle-700 hover:underline underline-offset-2">
                          {l.product.name}
                        </Link>
                        {!l.product.active && <span className="ml-2"><Pill>Inactive</Pill></span>}
                      </Td>
                      <Td className="text-xs text-ink-muted">
                        {[l.product.sku, l.product.hsn && `HSN ${l.product.hsn}`].filter(Boolean).join(" · ") || "—"}
                      </Td>
                      <Td right className="tnum">{inr(l.product.sale_rate)}</Td>
                      <Td right>
                        <span className={`tnum font-medium ${l.out ? "text-signal-red" : l.low ? "text-signal-ochre" : "text-ink"}`}>
                          {fmtQty(l.onHand)}
                        </span>{" "}
                        <span className="text-xs text-ink-muted">{l.product.unit}</span>
                        {l.out && <div className="text-2xs text-signal-red">Out of stock</div>}
                        {l.low && <div className="text-2xs text-signal-ochre">Running low</div>}
                      </Td>
                      <Td right className="tnum text-ink-soft">{inr(l.value)}</Td>
                      <Td right>
                        <span className="flex justify-end gap-2">
                          {canManage && l.product.active && (
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setAdjusting(l.product);
                                setAdj({ mode: "add", qty: "", reason: "" });
                                setAdjError(null);
                              }}
                            >
                              Adjust
                            </button>
                          )}
                          {canManage && (
                            <button className="btn btn-secondary btn-sm" onClick={() => startEdit(l.product)}>
                              Edit
                            </button>
                          )}
                          <RowActions kind="product" id={l.product.id} name={l.product.name} canEdit={false} />
                          <Link href={`/inventory/${l.product.id}`} className="p-2 text-ink-faint hover:text-ink" aria-label="Stock history">
                            <IconChevron className="w-4 h-4" />
                          </Link>
                        </span>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          </div>
        </Card>
      )}

      {/* ------------------------------ add / edit ------------------------------ */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.name}` : "Add a product"}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={saveProduct}>
              {editing ? "Save changes" : "Add product"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Product name" required>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. MS Angle 50x50x6" />
          </Field>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="SKU / code">
              <input className="input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            </Field>
            <Field label="HSN / SAC">
              <input className="input" inputMode="numeric" value={form.hsn} onChange={(e) => setForm({ ...form, hsn: e.target.value })} />
            </Field>
            <Field label="Unit">
              <Select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                {UNITS.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Sale rate" hint="Filled in on invoices">
              <input className="input" type="number" min={0} step="0.01" value={form.sale_rate} onChange={(e) => setForm({ ...form, sale_rate: e.target.value })} />
            </Field>
            <Field label="Purchase rate" hint="Used for stock value">
              <input className="input" type="number" min={0} step="0.01" value={form.purchase_rate} onChange={(e) => setForm({ ...form, purchase_rate: e.target.value })} />
            </Field>
            <Field label="GST rate">
              <Select value={String(form.gst_rate)} onChange={(e) => setForm({ ...form, gst_rate: Number(e.target.value) })}>
                {GST_RATES.map((r) => (
                  <option key={r} value={r}>
                    {r}%
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Opening stock" hint="What you already have today">
              <input className="input" type="number" min={0} step="any" value={form.opening_stock} onChange={(e) => setForm({ ...form, opening_stock: e.target.value })} />
            </Field>
            <Field label="Low-stock alert at" hint="Flag when stock falls to this quantity">
              <input className="input" type="number" min={0} step="any" value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} />
            </Field>
          </div>
          {editing && (
            <div className="pt-1">
              <button
                className="btn btn-ghost btn-sm -ml-3"
                onClick={() => {
                  store.setProductActive(editing.id, !editing.active);
                  setOpen(false);
                  toast(editing.active ? "Product made inactive" : "Product reactivated");
                }}
              >
                {editing.active ? "Make inactive (hide from invoices)" : "Reactivate this product"}
              </button>
            </div>
          )}
          {formError && <p className="text-[0.8125rem] text-signal-red">{formError}</p>}
        </div>
      </Modal>

      {/* ------------------------------- adjust ------------------------------- */}
      <Modal
        open={Boolean(adjusting)}
        onClose={() => setAdjusting(null)}
        title={adjusting ? `Adjust stock: ${adjusting.name}` : "Adjust stock"}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setAdjusting(null)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={applyAdjustment}>
              Update stock
            </button>
          </>
        }
      >
        {adjusting && (
          <div className="space-y-4">
            <p className="text-sm text-ink-soft">
              On hand now:{" "}
              <strong className="text-ink">
                {fmtQty(levels.find((l) => l.product.id === adjusting.id)?.onHand ?? 0)} {adjusting.unit}
              </strong>
            </p>
            <Field label="What happened?">
              <Select value={adj.mode} onChange={(e) => setAdj({ ...adj, mode: e.target.value as typeof adj.mode })}>
                <option value="add">Add stock (found, returned, received)</option>
                <option value="remove">Remove stock (damaged, lost, used)</option>
                <option value="set">Set to a counted quantity</option>
              </Select>
            </Field>
            <Field label={adj.mode === "set" ? "Counted quantity" : "Quantity"} required>
              <input
                className="input"
                type="number"
                min={0}
                step="any"
                value={adj.qty}
                onChange={(e) => {
                  setAdj({ ...adj, qty: e.target.value });
                  setAdjError(null);
                }}
              />
            </Field>
            <Field label="Reason" hint="Kept in the stock history">
              <input className="input" value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} placeholder="e.g. Damaged in transit" />
            </Field>
            {adjError && <p className="text-[0.8125rem] text-signal-red">{adjError}</p>}
          </div>
        )}
      </Modal>
      {toastNode}
    </>
  );
}
