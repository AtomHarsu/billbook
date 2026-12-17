"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { fmtQty, movementsFor, stockLevels } from "@/lib/inventory";
import { fmtDate, inr } from "@/lib/format";
import DeleteRecord from "@/components/DeleteRecord";
import {
  Card,
  EmptyState,
  PageHeader,
  Pill,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
} from "@/components/ui";

const KIND_LABEL = { opening: "Opening", purchase: "Purchased", sale: "Sold", adjustment: "Adjusted" } as const;

export default function ProductPage() {
  const params = useParams<{ id: string }>();
  const store = useStore();
  const book = useMemo(
    () => ({
      products: store.products,
      invoices: store.invoices,
      bills: store.bills,
      stockAdjustments: store.stockAdjustments,
    }),
    [store.products, store.invoices, store.bills, store.stockAdjustments]
  );

  const level = useMemo(() => stockLevels(book).find((l) => l.product.id === params.id), [book, params.id]);
  const moves = useMemo(() => movementsFor(params.id, book), [book, params.id]);

  if (!level) {
    return (
      <Card>
        <EmptyState
          title="Product not found"
          action={
            <Link href="/inventory" className="btn btn-primary">
              Back to inventory
            </Link>
          }
        />
      </Card>
    );
  }
  const { product } = level;

  return (
    <>
      <PageHeader
        back={{ href: "/inventory", label: "Inventory" }}
        title={product.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {product.sku && <span>SKU {product.sku}</span>}
            {product.hsn && <span>HSN {product.hsn}</span>}
            <span>
              {inr(product.sale_rate)} per {product.unit} · GST {product.gst_rate}%
            </span>
            {!product.active && <Pill>Inactive</Pill>}
          </span>
        }
      />

      <StatStrip
        className="mb-5"
        items={[
          {
            label: "On hand",
            value: `${fmtQty(level.onHand)} ${product.unit}`,
            tone: level.out ? "bad" : level.low ? "warn" : "brand",
            hint: level.out ? "Out of stock" : level.low ? "Running low" : undefined,
          },
          { label: "Purchased", value: fmtQty(level.purchased + level.opening), hint: "including opening stock" },
          { label: "Sold", value: fmtQty(level.sold) },
          { label: "Stock value", value: inr(level.value, { decimals: false }), hint: "at purchase rate" },
        ]}
      />

      <Card title="Stock history" padded={false}>
        {moves.length === 0 ? (
          <EmptyState title="No movement yet" body="Sales, purchases and adjustments for this product will appear here." />
        ) : (
          <div className="px-5 pb-4">
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Type</Th>
                    <Th>Reference</Th>
                    <Th right>Change</Th>
                    <Th right>Balance</Th>
                  </tr>
                </thead>
                <tbody>
                  {[...moves].reverse().map((m) => (
                    <tr key={m.key} className="hover:bg-canvas/60">
                      <Td className="whitespace-nowrap text-ink-muted">{fmtDate(m.date)}</Td>
                      <Td className="text-ink-soft">{KIND_LABEL[m.kind]}</Td>
                      <Td>
                        {m.href ? (
                          <Link href={m.href} className="text-bottle-700 hover:underline underline-offset-2">
                            {m.ref}
                          </Link>
                        ) : (
                          m.ref
                        )}
                      </Td>
                      <Td right className={`tnum font-medium ${m.qty < 0 ? "text-signal-red" : "text-signal-green"}`}>
                        {m.qty > 0 ? "+" : ""}
                        {fmtQty(m.qty)}
                      </Td>
                      <Td right className="tnum">{fmtQty(m.balance)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          </div>
        )}
      </Card>

      <DeleteRecord kind="product" id={product.id} name={product.name} redirect="/inventory" />
    </>
  );
}
