"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { ConfirmDialog } from "./ui";

const WHAT: Record<string, string> = {
  customer: "this customer together with all of their invoices and receipts",
  vendor: "this vendor together with all of their bills and payments",
  invoice: "this invoice (receipts recorded against it stay as unallocated advances)",
  bill: "this bill (payments recorded against it stay as unallocated advances)",
  product: "this product and its stock history",
};

/** Permanent delete for admins. The database refuses anyone else. */
export default function DeleteRecord({
  kind,
  id,
  name,
  redirect,
}: {
  kind: "invoice" | "bill" | "customer" | "vendor" | "product";
  id: string;
  name: string;
  redirect: string;
}) {
  const store = useStore();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  if (!store.allows("record.delete")) return null;
  return (
    <>
      <div className="no-print mt-3 flex justify-end">
        <button className="btn btn-danger btn-sm" onClick={() => setOpen(true)}>
          Delete permanently
        </button>
      </div>
      <ConfirmDialog
        open={open}
        title={`Delete ${name}?`}
        body={`This permanently deletes ${WHAT[kind]}. It cannot be undone. Use Deactivate or Cancel instead if you want to keep the history.`}
        confirmLabel="Delete permanently"
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          store.deleteRecord(kind, id);
          setOpen(false);
          router.push(redirect);
        }}
      />
    </>
  );
}
