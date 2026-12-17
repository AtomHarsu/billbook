"use client";

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { ConfirmDialog } from "./ui";

type Kind = "invoice" | "bill" | "customer" | "vendor" | "product" | "payment";

const WHAT: Record<Kind, string> = {
  customer: "this customer together with all of their invoices and receipts",
  vendor: "this vendor together with all of their bills and payments",
  invoice: "this invoice (receipts recorded against it stay as unallocated advances)",
  bill: "this bill (payments recorded against it stay as unallocated advances)",
  product: "this product and its stock history",
  payment: "this payment entry (the linked balances go back up)",
};

/** Edit and Delete buttons for a row of a list. Each only shows if the signed-in role may use it. */
export default function RowActions({
  kind,
  id,
  name,
  editHref,
  onEdit,
  canEdit,
}: {
  kind: Kind;
  id: string;
  name: string;
  editHref?: string;
  onEdit?: () => void;
  canEdit: boolean;
}) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const canDelete = store.allows("record.delete");
  if (!canEdit && !canDelete) return null;
  return (
    <>
      <span className="flex justify-end gap-1.5 whitespace-nowrap">
        {canEdit && editHref && (
          <Link href={editHref} className="btn btn-secondary btn-sm">
            Edit
          </Link>
        )}
        {canEdit && onEdit && (
          <button className="btn btn-secondary btn-sm" onClick={onEdit}>
            Edit
          </button>
        )}
        {canDelete && (
          <button className="btn btn-danger btn-sm" onClick={() => setOpen(true)}>
            Delete
          </button>
        )}
      </span>
      <ConfirmDialog
        open={open}
        title={`Delete ${name}?`}
        body={`This permanently deletes ${WHAT[kind]}. It cannot be undone.`}
        confirmLabel="Delete permanently"
        requireReason={kind === "payment"}
        onCancel={() => setOpen(false)}
        onConfirm={(reason) => {
          if (kind === "payment") store.deletePayment(id, reason);
          else store.deleteRecord(kind, id);
          setOpen(false);
        }}
      />
    </>
  );
}
