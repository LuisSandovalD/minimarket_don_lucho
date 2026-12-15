import { notFound } from "next/navigation";
import Link from "next/link";
import { Package, Pencil } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { dateTime, money } from "@/lib/utils";
import { ImageUpload } from "@/components/image-upload";
import { ProductImage } from "@/components/product-visual";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";

export const dynamic = "force-dynamic";

export default async function ProductDetail({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePermission("products.view");
  const canEdit = actor.permissions.includes("products.update") || actor.permissions.includes("products.change_price");
  const canCost = actor.permissions.includes("products.view_cost");
  const { id } = await params;
  const product = await db.product.findUnique({ where: { id, deletedAt: null }, include: { unitOfMeasure: true, category: true, brand: true, barcodes: true, priceHistory: { orderBy: { createdAt: "desc" }, take: 20, select: { id: true, oldPrice: true, newPrice: true, reason: true, createdAt: true } }, batches: { orderBy: { expiresAt: "asc" }, take: 20 } } });
  if (!product) notFound();
  const low = product.stock.lessThanOrEqualTo(product.minimumStock);
  const info = [["Precio de venta", money(product.salePrice.toString())],...(canCost?[["Precio de compra", money(product.purchasePrice.toString())]]:[]),["Precio mayorista", product.wholesalePrice===null?"—":money(product.wholesalePrice.toString())],["Precio promocional",product.promotionalPrice===null?"—":money(product.promotionalPrice.toString())],["Marca",product.brand?.name??"Sin marca"],["Unidad",product.unitOfMeasure.name],["Stock actual", `${product.stock} ${product.unitOfMeasure.symbol}`],["Stock mínimo", `${product.minimumStock} ${product.unitOfMeasure.symbol}`],["SKU", product.sku],["Códigos", product.barcodes.map(b => b.code).join(", ") || "—"]];

  return <div className="w-full min-w-0 space-y-6">
    <div className="panel-intro flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div className="space-y-1"><div className="flex flex-wrap items-center gap-2"><Package className="size-5 text-muted-foreground"/><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{product.name}</h1><Badge variant="secondary" className={low?"bg-amber-500/10 text-amber-700 dark:text-amber-400":"bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"}>{product.stock.lessThanOrEqualTo(0)?"Sin existencias":low?"Stock bajo":"Disponible"}</Badge></div><p className="text-sm text-muted-foreground">{product.sku} · {product.category?.name??"Sin categoría"}</p></div>{canEdit&&<Button asChild className="w-fit"><Link href={`/products/${product.id}/edit`}><Pencil className="size-4"/>Editar producto</Link></Button>}</div>
    <div className="panel-stagger grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,.7fr)_minmax(0,1.3fr)]">
      <Card className="panel-surface min-w-0 overflow-hidden rounded-2xl border shadow-sm"><CardContent className="p-4 sm:p-5"><ProductImage src={product.imageUrl} alt={product.name} className="h-48 w-full rounded-xl bg-muted/40 sm:h-64"/>{actor.permissions.includes("products.update")&&<div className="mt-4"><ImageUpload kind="products" id={product.id} imageUrl={product.imageUrl}/></div>}</CardContent></Card>
      <Card className="panel-surface min-w-0 rounded-2xl border shadow-sm"><CardHeader><CardTitle className="text-base">Información del producto</CardTitle><CardDescription>Precios, stock y códigos registrados.</CardDescription></CardHeader><CardContent><dl className="grid gap-3 sm:grid-cols-2">{info.map(([label,value])=><div key={label} className="rounded-xl border bg-muted/25 p-4"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-base font-semibold">{value}</dd></div>)}</dl></CardContent></Card>
    </div>
    <Card className="panel-surface min-w-0 rounded-2xl border shadow-sm"><CardHeader><CardTitle className="text-base">Historial de precios de venta</CardTitle><CardDescription>Últimos 20 cambios registrados.</CardDescription></CardHeader><CardContent>{product.priceHistory.length?<div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Precio anterior</TableHead><TableHead>Precio nuevo</TableHead><TableHead>Motivo</TableHead></TableRow></TableHeader><TableBody>{product.priceHistory.map(row=><TableRow key={row.id}><TableCell>{dateTime(row.createdAt)}</TableCell><TableCell>{money(row.oldPrice.toString())}</TableCell><TableCell>{money(row.newPrice.toString())}</TableCell><TableCell className="whitespace-normal break-words">{row.reason??"—"}</TableCell></TableRow>)}</TableBody></Table></div>:<p className="text-sm text-muted-foreground">No hay cambios de precio registrados.</p>}</CardContent></Card>
    <Card className="panel-surface min-w-0 rounded-2xl border shadow-sm"><CardHeader><CardTitle className="text-base">Lotes</CardTitle><CardDescription>Últimos 20 lotes ordenados por vencimiento.</CardDescription></CardHeader><CardContent className="p-0">{product.batches.length?<ScrollArea className="w-full"><Table><TableHeader><TableRow><TableHead className="pl-6">Lote</TableHead><TableHead className="text-right">Cantidad</TableHead><TableHead>Recibido</TableHead><TableHead className="pr-6">Vencimiento</TableHead></TableRow></TableHeader><TableBody>{product.batches.map(batch=><TableRow key={batch.id}><TableCell className="pl-6 font-mono text-xs">{batch.batchNumber}</TableCell><TableCell className="text-right">{batch.quantity.toString()}</TableCell><TableCell className="text-muted-foreground">{dateTime(batch.receivedAt)}</TableCell><TableCell className="pr-6">{batch.expiresAt?<Badge variant="secondary" className="font-normal">{dateTime(batch.expiresAt)}</Badge>:<span className="text-muted-foreground">—</span>}</TableCell></TableRow>)}</TableBody></Table><ScrollBar orientation="horizontal"/></ScrollArea>:<div className="flex min-h-40 flex-col items-center justify-center text-center"><Package className="mb-3 size-8 text-muted-foreground/40"/><p className="text-sm font-medium">Sin lotes registrados</p><p className="mt-1 text-xs text-muted-foreground">Se crearán al registrar compras con lote o vencimiento.</p></div>}</CardContent></Card>
  </div>;
}
