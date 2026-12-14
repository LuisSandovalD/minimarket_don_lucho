"use client";
import { TransactionWizard } from "./transaction-wizard";
export function ManualSaleForm({ customers, canCreateCustomer, requireDigitalReference }: { customers: { id: string; name: string; general?: boolean }[]; canCreateCustomer?: boolean; requireDigitalReference?: boolean }) {
  return <TransactionWizard kind="sale" parties={customers} canCreateCustomer={canCreateCustomer} requireDigitalReference={requireDigitalReference} />;
}
