"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import BillForm from "@/components/BillForm";
import { Card, EmptyState } from "@/components/ui";

export default function NewBillPage() {
  const { allows } = useStore();

  if (!allows("bill.manage")) {
    return (
      <Card>
        <EmptyState
          title="You don't have permission to record purchase bills"
          body="Ask your admin to change your role if you need access."
          action={
            <Link href="/bills" className="btn btn-secondary">
              Back to bills
            </Link>
          }
        />
      </Card>
    );
  }

  return <BillForm />;
}
