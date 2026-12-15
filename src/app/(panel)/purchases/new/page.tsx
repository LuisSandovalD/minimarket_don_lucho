import { ModuleHeader } from "@/components/panel/module-header";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PurchaseForm } from "@/components/purchase-form";
import { Card, CardContent } from "@/components/ui/card";
import { ClipboardList } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function NewPurchasePage() {
  await requirePermission("purchases.create");
  const suppliers = await db.supplier.findMany({ where: { active: true, deletedAt: null }, select: { id: true, legalName: true, tradeName: true }, orderBy: { legalName: "asc" }, take: 500 });

  return (
    <div className="module-page">
      <ModuleHeader title="Nueva compra" description={<>Registra ingreso de mercadería seleccionando productos con imagen.</>} icon={ClipboardList}/>
      <Card className="panel-surface rounded-2xl border shadow-sm"><CardContent className="p-4 sm:p-6"><PurchaseForm suppliers={suppliers.map(s=>({id:s.id,name:s.tradeName||s.legalName}))}/></CardContent></Card>
    </div>
  );
}
