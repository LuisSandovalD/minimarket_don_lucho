import { requirePermission } from "@/lib/auth";
import { LabelPrinter } from "@/components/label-printer";

export const dynamic = "force-dynamic";

export default async function LabelsPage() {
  await requirePermission("products.view");

  return (
    <div className="w-full min-w-0 space-y-7">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Etiquetas de productos</h1>
        <p className="text-sm text-muted-foreground">Selecciona los productos que quieres imprimir y ajusta el número de copias.</p>
      </header>

      <LabelPrinter />
    </div>
  );
}