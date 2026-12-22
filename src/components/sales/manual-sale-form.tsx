"use client";
import { TransactionWizard } from "@/components/sales/transaction-wizard";
export function ManualSaleForm({ customers, canCreateCustomer, requireDigitalReference }: { customers: { id: string; name: string; general?: boolean; dni?: string; ruc?: string }[]; canCreateCustomer?: boolean; requireDigitalReference?: boolean }) {
  return <TransactionWizard kind="sale" parties={customers} canCreateCustomer={canCreateCustomer} requireDigitalReference={requireDigitalReference} />;
}
