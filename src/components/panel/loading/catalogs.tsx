"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { catalogConfig } from "@/modules/admin/config";
import { productGrid, detailGrid, labelGrid } from "../layout-classes";
import { useLoadingAccess } from "./context";
import { HeaderSkeleton, ActionsSkeleton, FieldSkeleton, TableSkeleton, SearchSkeleton, PaginationSkeleton, SectionHeaderSkeleton } from "./primitives";

export function ProductsSkeleton({ view }: {view: "grid"|"list"}) {
  const { permissions } = useLoadingAccess();
  const has=(key:string)=>permissions.includes(key);
  const canView=has("products.view"), canEdit=has("products.update")||has("products.change_price");
  return <><HeaderSkeleton actions={Number(has("products.create"))}/><ActionsSkeleton count={(canView?4:0)+Number(has("inventory.view"))}/>{canView&&<>
    <div className="flex flex-wrap items-end justify-between gap-3"><div className="min-w-0 flex-1"><Skeleton className="mb-2 h-5 w-40"/><div className="flex gap-2"><Skeleton className="h-9 min-w-0 flex-1"/><Skeleton className="h-9 w-20"/></div></div><div className="flex shrink-0 gap-1 rounded-lg border bg-card p-1"><Skeleton className="h-8 w-24"/><Skeleton className="h-8 w-16"/></div></div>
    {view==="list"?<TableSkeleton photo columns={["Producto","SKU / código","Precio","Stock","Estado",...(canEdit?["Acciones"]:[])]}/>:<div data-testid="product-grid-loading" className={productGrid}>{Array.from({length:25},(_,i)=><article key={i} className="flex min-w-0 flex-col rounded-2xl border bg-card p-3 shadow-sm"><Skeleton className="h-40 w-full rounded-xl sm:h-44"/><div className="space-y-1 px-1 pt-3"><Skeleton className="h-4 w-24 max-w-full"/><div className="min-h-10 space-y-1"><Skeleton className="h-4 w-full"/><Skeleton className="h-4 w-2/3"/></div><Skeleton className="h-4 w-20"/></div><div className="mt-auto space-y-3 px-1 pt-4"><div className="flex flex-wrap items-end justify-between gap-2"><div className="space-y-1"><Skeleton className="h-4 w-20"/><Skeleton className="h-7 w-24"/></div><Skeleton className="h-5 w-16 rounded-full"/></div><div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"><Skeleton className="h-4 w-20"/>{canEdit&&<Skeleton className="h-8 w-16"/>}</div></div></article>)}</div>}
    <PaginationSkeleton/>
  </>}</>;
}

export function CatalogSkeleton({kind}: {kind:string}) {
  const {permissions}=useLoadingAccess();
  const config=catalogConfig[kind];
  if(!config)return <HeaderSkeleton/>;
  const fields=config.fields.filter(f=>!["password","textarea","boolean"].includes(f.type??"text")).slice(0,4);
  return <>{["categories","brands","units","suppliers","customers"].includes(kind)&&<Skeleton className="h-8 w-36"/>}<HeaderSkeleton actions={Number(permissions.includes(config.create))}/><SearchSkeleton/><TableSkeleton columns={[...fields.map(f=>f.label),"Estado","Acciones"]}/><PaginationSkeleton/></>;
}

export function ProductDetailSkeleton() {
  const {permissions}=useLoadingAccess();
  const update=permissions.includes("products.update"), edit=update||permissions.includes("products.change_price");
  return <><HeaderSkeleton actions={1+Number(edit)}/><div className={detailGrid}>
    <Card><CardContent className="p-4 sm:p-5"><Skeleton className="h-48 w-full rounded-xl sm:h-64"/>{update&&<div className="mt-4 space-y-2"><Skeleton className="h-4 w-32"/><Skeleton className="h-9 w-full"/></div>}</CardContent></Card>
    <Card><SectionHeaderSkeleton/><CardContent><div className="grid gap-3 sm:grid-cols-2">{Array.from({length:permissions.includes("products.view_cost")?10:9},(_,i)=><div key={i} className="space-y-1 rounded-xl border bg-muted/25 p-4"><Skeleton className="h-4 w-28 max-w-full"/><Skeleton className="h-6 w-24 max-w-full"/></div>)}</div></CardContent></Card>
  </div><TableSkeleton header columns={["Fecha","Precio anterior","Precio nuevo","Motivo"]} rows={2}/><TableSkeleton header columns={["Lote","Cantidad","Recibido","Vencimiento"]} rows={2}/></>;
}

export function ProductEditSkeleton(){
  const {permissions}=useLoadingAccess();
  const canEdit=permissions.includes("products.update"),canPrice=permissions.includes("products.change_price");
  return <><HeaderSkeleton/><div className="w-full min-w-0 space-y-5">{canEdit&&<Card><SectionHeaderSkeleton/><CardContent className="grid gap-5 md:grid-cols-2 xl:grid-cols-3"><FieldSkeleton className="md:col-span-2 xl:col-span-3"/>{Array.from({length:3},(_,i)=><FieldSkeleton key={i}/>)}<FieldSkeleton className="md:col-span-2 xl:col-span-3" height="h-16"/><FieldSkeleton/><FieldSkeleton hint/></CardContent></Card>}{canPrice&&<Card><SectionHeaderSkeleton/><CardContent className="grid gap-5 sm:grid-cols-2">{Array.from({length:permissions.includes("products.view_cost")?4:3},(_,i)=><FieldSkeleton key={i} hint/>)}</CardContent></Card>}<div className="flex justify-end gap-3 border-t pt-5"><Skeleton className="h-9 w-24"/><Skeleton className="h-9 w-36"/></div></div></>;
}

export function LabelsSkeleton(){
  return <><HeaderSkeleton/><div className={labelGrid}><Card><CardHeader className="px-5 pt-5 pb-4 sm:px-6 sm:pt-6"><div className="flex flex-wrap items-center justify-between gap-3"><Skeleton className="h-5 w-24"/><div className="flex gap-2"><Skeleton className="h-8 w-28"/><Skeleton className="h-8 w-24"/></div></div></CardHeader><CardContent className="space-y-4 px-5 pb-5 sm:px-6 sm:pb-6"><Skeleton className="h-10 w-full"/><div className="flex flex-wrap items-center justify-between gap-2"><Skeleton className="h-5 w-24"/><div className="flex flex-wrap gap-2"><Skeleton className="h-8 w-36"/><Skeleton className="h-8 w-48 max-w-full"/></div></div><ul className="divide-y divide-border rounded-xl border">{Array.from({length:10},(_,i)=><li key={i} className="flex items-center gap-3 px-3 py-3 sm:px-4"><Skeleton className="size-4 shrink-0"/><div className="min-w-0 flex-1 space-y-1"><Skeleton className="h-5 w-56 max-w-full"/><Skeleton className="h-4 w-24"/></div></li>)}</ul><PaginationSkeleton/></CardContent></Card><Card className="xl:sticky xl:top-20"><CardHeader className="px-5 pt-5 pb-4 sm:px-6 sm:pt-6"><Skeleton className="h-5 w-24"/></CardHeader><CardContent className="space-y-5 px-5 pb-5 sm:px-6 sm:pb-6"><FieldSkeleton/><FieldSkeleton/><div className="border-t pt-5"><Skeleton className="h-5 w-32"/></div><Skeleton className="h-9 w-full"/></CardContent></Card></div></>;
}
