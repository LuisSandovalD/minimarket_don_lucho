import { ModuleHeader } from "@/components/panel/module-header";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { ProductEditForm } from "@/components/products/product-edit-form";

export const dynamic = "force-dynamic";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePermission("products.view");
  const canEdit = actor.permissions.includes("products.update");
  const canPrice = actor.permissions.includes("products.change_price");
  if (!canEdit && !canPrice) notFound();
  const { id } = await params;
  const product = await db.product.findFirst({ where: { id, deletedAt: null }, include: { unitOfMeasure: true } });
  if (!product) notFound();
  const [categories, brands] = canEdit ? await Promise.all([
    db.productCategory.findMany({ where: { OR: [{ active: true, deletedAt: null }, ...(product.categoryId ? [{ id: product.categoryId }] : [])] }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.brand.findMany({ where: { OR: [{ active: true, deletedAt: null }, ...(product.brandId ? [{ id: product.brandId }] : [])] }, select: { id: true, name: true }, orderBy: { name: "asc" } })
  ]) : [[], []];
  return <div className="module-page">
    <ModuleHeader title="Editar producto" description={<>{product.name} · {product.sku}</>} icon={Pencil}/>
    <ProductEditForm canEdit={canEdit} canPrice={canPrice} categories={categories} brands={brands} product={{
      id: product.id, version: product.updatedAt.toISOString(), name: product.name, shortName: product.shortName??"", description: product.description??"", categoryId: product.categoryId??"", brandId: product.brandId??"", minimumStock: product.minimumStock.toString(), salePrice: product.salePrice.toString(), purchasePrice: canPrice && actor.permissions.includes("products.view_cost") ? product.purchasePrice.toString() : undefined, wholesalePrice: product.wholesalePrice?.toString()??"", promotionalPrice: product.promotionalPrice?.toString()??"", unit: product.unitOfMeasure.symbol, allowsDecimals: product.allowsDecimals
    }}/>
  </div>;
}
