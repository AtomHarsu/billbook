"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import InvoiceForm from "@/components/InvoiceForm";
import { Card, EmptyState } from "@/components/ui";

export default function EditInvoicePage() {
  const params = useParams<{ id: string }>();
  const store = useStore();
  const invoice = store.invoices.find((i) => i.id === params.id);

  if (!invoice) {
    return (
      <Card>
        <EmptyState
          title="Invoice not found"
          action={
            <Link href="/invoices" className="btn btn-primary">
              Back to invoices
            </Link>
          }
        />
      </Card>
    );
  }

  if (!store.allows("invoice.edit")) {
    return (
      <Card>
        <EmptyState
          title="You don't have permission to edit invoices"
          action={
            <Link href={`/invoices/${invoice.id}`} className="btn btn-secondary">
              Back to invoice
            </Link>
          }
        />
      </Card>
    );
  }

  if (invoice.status === "cancelled") {
    return (
      <Card>
        <EmptyState
          title="Cancelled invoices cannot be edited"
          body="The record is kept for your audit trail. Create a fresh invoice instead."
          action={
            <Link href={`/invoices/${invoice.id}`} className="btn btn-secondary">
              Back to invoice
            </Link>
          }
        />
      </Card>
    );
  }

  return <InvoiceForm existing={invoice} />;
}
