"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import InvoiceForm from "@/components/InvoiceForm";
import { Card, EmptyState } from "@/components/ui";

export default function NewInvoicePage() {
  const { allows } = useStore();

  if (!allows("invoice.create")) {
    return (
      <Card>
        <EmptyState
          title="You don't have permission to create invoices"
          body="Ask your admin to change your role if you need access."
          action={
            <Link href="/invoices" className="btn btn-secondary">
              Back to invoices
            </Link>
          }
        />
      </Card>
    );
  }

  return <InvoiceForm />;
}
