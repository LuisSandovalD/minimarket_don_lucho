"use client";
import { TransactionWizard } from "@/components/sales/transaction-wizard";
export function PurchaseForm({ suppliers }: { suppliers: { id: string; name: string }[] }) {
  return <TransactionWizard kind="purchase" parties={suppliers} />;
}
