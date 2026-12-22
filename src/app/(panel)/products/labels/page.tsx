import { ModuleHeader } from "@/components/panel/module-header";
import { QrCode } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { LabelPrinter } from "@/components/sales/label-printer";

export const dynamic = "force-dynamic";

export default async function LabelsPage() {
  await requirePermission("products.view");

  return (
    <div className="module-page">
      <ModuleHeader title="Etiquetas de productos" description="Selecciona los productos que quieres imprimir y ajusta el número de copias." icon={QrCode}/>

      <LabelPrinter />
    </div>
  );
}