"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import BillForm from "@/components/BillForm";
import { Card, EmptyState } from "@/components/ui";

export default function EditBillPage() {
  const params = useParams<{ id: string }>();
  const store = useStore();
  const bill = store.bills.find((b) => b.id === params.id);

  if (!bill) {
    return (
      <Card>
        <EmptyState
          title="Bill not found"
          action={
            <Link href="/bills" className="btn btn-primary">
              Back to bills
            </Link>
          }
        />
      </Card>
    );
  }

  if (!store.allows("bill.manage")) {
    return (
      <Card>
        <EmptyState
          title="You don't have permission to edit purchase bills"
          action={
            <Link href={`/bills/${bill.id}`} className="btn btn-secondary">
              Back to bill
            </Link>
          }
        />
      </Card>
    );
  }

  return <BillForm existing={bill} />;
}
