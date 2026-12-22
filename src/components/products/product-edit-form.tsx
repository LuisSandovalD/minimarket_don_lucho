"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { editProductAction } from "@/modules/products/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

type Option = { id: string; name: string };
type Product = { id: string; version: string; name: string; shortName: string; description: string; categoryId: string; brandId: string; minimumStock: string; salePrice: string; purchasePrice?: string; wholesalePrice: string; promotionalPrice: string; unit: string; allowsDecimals: boolean };
export function ProductEditForm({ product, categories, brands, canEdit, canPrice }: { product: Product; categories: Option[]; brands: Option[]; canEdit: boolean; canPrice: boolean }) {
  const [state, action, pending] = useActionState(editProductAction, null);
  const [values, setValues] = useState(product);
  const [reason, setReason] = useState("");
  const disabled = pending || state?.success === true;
  const priceKeys = ["salePrice", "purchasePrice", "wholesalePrice", "promotionalPrice"] as const;
  const priceChanged = canPrice && priceKeys.some(key => product[key] !== undefined && (values[key] === "" || product[key] === "" ? values[key] !== product[key] : Number(values[key]) !== Number(product[key])));
  const changed = priceChanged || canEdit && (["name", "shortName", "description", "categoryId", "brandId", "minimumStock"] as const).some(key => values[key] !== product[key]);
  return <form action={action} className="w-full min-w-0 space-y-5">
    <input type="hidden" name="id" value={product.id} /><input type="hidden" name="version" value={product.version} />
    {canEdit && <Card><CardHeader><CardTitle>Datos generales</CardTitle><CardDescription>Actualiza la información del catálogo sin modificar el stock ni los códigos.</CardDescription></CardHeader><CardContent className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      <div className="space-y-2 md:col-span-2 xl:col-span-3"><Label htmlFor="edit-name">Nombre *</Label><Input id="edit-name" name="name" required minLength={2} maxLength={180} value={values.name} disabled={disabled} onChange={e=>setValues(v=>({...v,name:e.target.value}))}/></div>
      <div className="space-y-2"><Label htmlFor="edit-shortName">Nombre corto</Label><Input id="edit-shortName" name="shortName" maxLength={80} value={values.shortName} disabled={disabled} onChange={e=>setValues(v=>({...v,shortName:e.target.value}))}/></div>
      <div className="space-y-2"><Label htmlFor="edit-category">Categoría</Label><input type="hidden" name="categoryId" value={values.categoryId}/><Select value={values.categoryId || "none"} disabled={disabled} onValueChange={value=>setValues(v=>({...v,categoryId:value==="none"?"":value}))}><SelectTrigger id="edit-category" className="w-full"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">Sin categoría</SelectItem>{categories.map(c=><SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2"><Label htmlFor="edit-brand">Marca</Label><input type="hidden" name="brandId" value={values.brandId}/><Select value={values.brandId || "none"} disabled={disabled} onValueChange={value=>setValues(v=>({...v,brandId:value==="none"?"":value}))}><SelectTrigger id="edit-brand" className="w-full"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">Sin marca</SelectItem>{brands.map(c=><SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2 md:col-span-2 xl:col-span-3"><Label htmlFor="edit-description">Descripción</Label><Textarea id="edit-description" name="description" maxLength={2000} value={values.description} disabled={disabled} onChange={e=>setValues(v=>({...v,description:e.target.value}))}/></div>
      <div className="space-y-2"><Label htmlFor="edit-minimum">Stock mínimo ({product.unit})</Label><Input id="edit-minimum" name="minimumStock" type="number" min="0" step={product.allowsDecimals?"0.0001":"1"} required value={values.minimumStock} disabled={disabled} onChange={e=>setValues(v=>({...v,minimumStock:e.target.value}))}/></div>
      <div className="space-y-2"><Label>Unidad de medida</Label><p className="rounded-md border bg-muted/30 px-3 py-2 text-sm">{product.unit}</p><p className="text-xs text-muted-foreground">La unidad y el stock se gestionan por separado para conservar el historial.</p></div>
    </CardContent></Card>}
    {canPrice && <Card><CardHeader><CardTitle>Precios</CardTitle><CardDescription>El nuevo precio de venta se usa en las próximas ventas. Los precios mayorista y promocional son datos del catálogo; no cambian las reglas de cobro. No se modifican ventas anteriores ni el costo promedio.</CardDescription></CardHeader><CardContent className="grid gap-5 sm:grid-cols-2">
      {priceKeys.filter(key=>product[key]!==undefined).map(key=><div key={key} className="space-y-2"><Label htmlFor={"edit-"+key}>{{salePrice:"Precio de venta",purchasePrice:"Precio de compra de referencia",wholesalePrice:"Precio mayorista",promotionalPrice:"Precio promocional"}[key]} (S/)</Label><Input id={"edit-"+key} name={key} type="number" min="0" max="9999999999.9999" step="0.0001" required={key==="salePrice"||key==="purchasePrice"} value={values[key]??""} disabled={disabled} onChange={e=>setValues(v=>({...v,[key]:e.target.value}))}/><p className="text-xs text-muted-foreground">Actual: {product[key]===""?"Sin definir":"S/ "+product[key]}</p></div>)}
      {priceChanged && <div className="space-y-2 sm:col-span-2"><Label htmlFor="edit-reason">Motivo del cambio *</Label><Textarea id="edit-reason" name="reason" required minLength={3} maxLength={500} value={reason} disabled={disabled} onChange={e=>setReason(e.target.value)} placeholder="Ej. Actualización del precio del proveedor"/></div>}
    </CardContent></Card>}
    {state && <p role={state.success?"status":"alert"} className={state.success?"rounded-lg border bg-muted/30 p-3 text-sm":"rounded-lg border border-destructive/30 p-3 text-sm text-destructive"}>{state.success?"Cambios guardados correctamente.":state.message}</p>}
    <div className="flex flex-wrap justify-end gap-3 border-t pt-5"><Button variant="outline" asChild><Link href={`/products/${product.id}`}>{state?.success?"Volver al producto":"Cancelar"}</Link></Button>{!state?.success&&<Button type="submit" disabled={disabled||!changed}>{pending?<Loader2 className="animate-spin"/>:<Save/>}{pending?"Guardando…":"Guardar cambios"}</Button>}</div>
  </form>;
}
