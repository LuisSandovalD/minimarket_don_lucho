import { ModuleHeader } from "@/components/panel/module-header";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { customerSearchSelect, presentCustomer } from "@/modules/customers/search";
import { ManualSaleForm } from "@/components/manual-sale-form";
import { Card, CardContent } from "@/components/ui/card";
import { ShoppingCart } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function NewSalePage() {
  const actor = await requirePermission("sales.create");
  const settings = await db.businessSettings.findUnique({ where: { id: "singleton" }, select: { requireDigitalReference: true } });

  const general = await db.customer.findFirst({ where: { general: true, active: true, deletedAt: null }, select: customerSearchSelect });
  const list = general ? [presentCustomer(general)] : [];

  return (
    <div className="module-page">
      <ModuleHeader title="Nueva venta" description={<>Registra una venta manual con cliente, productos y método de pago.</>} icon={ShoppingCart}/>

      <Card className="panel-surface rounded-2xl border shadow-sm">
        <CardContent className="p-4 sm:p-6">
          <ManualSaleForm customers={list} canCreateCustomer={actor.permissions.includes("customers.create")} requireDigitalReference={settings?.requireDigitalReference} />
        </CardContent>
      </Card>
    </div>
  );
}