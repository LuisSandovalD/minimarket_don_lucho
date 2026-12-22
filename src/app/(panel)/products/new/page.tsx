import { ModuleHeader } from "@/components/panel/module-header";
import { PackagePlus } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { ProductForm } from "@/components/products/product-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  await requirePermission("products.create");

  const [units, categories, brands] = await Promise.all([
    db.unitOfMeasure.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.productCategory.findMany({ where: { active: true, deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.brand.findMany({ where: { active: true, deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } })
  ]);

  return (
    <div className="module-page">
      <ModuleHeader title="Nuevo producto" description={<>Registra precios, unidad, categoría y stock inicial.</>} icon={PackagePlus}/>

      <Card className="panel-surface rounded-2xl border shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Información del producto</CardTitle>
          <CardDescription>El SKU y código QR se generan automáticamente si no los indicas.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProductForm units={units} categories={categories} brands={brands} />
        </CardContent>
      </Card>
    </div>
  );
}
