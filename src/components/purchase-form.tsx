"use client";
import { TransactionWizard } from "./transaction-wizard";
export function PurchaseForm({ suppliers }: { suppliers: { id: string; name: string }[] }) {
  return <TransactionWizard kind="purchase" parties={suppliers} />;
}
