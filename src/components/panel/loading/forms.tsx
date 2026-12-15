"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { useLoadingAccess } from "./context";
import { HeaderSkeleton, FieldSkeleton, SectionHeaderSkeleton, StepperSkeleton, StepActionsSkeleton } from "./primitives";
import { importConfig } from "@/modules/imports/config";

export function TransactionSkeleton({purchase=false}: {purchase?:boolean}) {
  const {permissions}=useLoadingAccess();
  const register=!purchase&&permissions.includes("customers.create");
  return <><HeaderSkeleton/><Card><CardContent className="p-4 sm:p-6"><div className="w-full min-w-0 space-y-6"><StepperSkeleton steps={[purchase?"Proveedor":"Cliente","Productos","Pago","Confirmación"]}/><section className="w-full min-w-0 space-y-5 py-2"><div className="space-y-1"><Skeleton className="h-7 w-48"/><Skeleton className="h-5 w-80 max-w-full"/></div><div className="grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_auto]"><FieldSkeleton height={purchase?"h-9":"h-11"} hint={!purchase}/>{register&&<Skeleton className="h-11 w-36 sm:mt-7"/>}</div></section><StepActionsSkeleton/></div></CardContent></Card></>;
}
export function ProductNewSkeleton(){
  return <><HeaderSkeleton/><Card><SectionHeaderSkeleton/><CardContent><div className="space-y-5"><StepperSkeleton steps={["Datos del producto","Precios e inventario","Confirmación"]}/><div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"><FieldSkeleton className="sm:col-span-2 xl:col-span-3"/><Skeleton className="h-5 w-80 max-w-full sm:col-span-2 xl:col-span-3"/>{Array.from({length:4},(_,i)=><FieldSkeleton key={i}/>)}</div><StepActionsSkeleton/></div></CardContent></Card></>;
}
export function OperationSkeleton({allowed=true}: {allowed?:boolean}){
  return <Card><SectionHeaderSkeleton/><CardContent>{allowed?<div className="space-y-6"><StepperSkeleton steps={["Tipo de operación","Datos de la operación","Confirmación"]}/><FieldSkeleton/><StepActionsSkeleton/></div>:<div className="flex min-h-40 flex-col items-center justify-center gap-2"><Skeleton className="size-8"/><Skeleton className="h-5 w-48"/><Skeleton className="h-4 w-64 max-w-full"/></div>}</CardContent></Card>;
}
export function CashSkeleton(){
  const {cashOpen}=useLoadingAccess();
  return <><HeaderSkeleton actions={1}/><Card><SectionHeaderSkeleton/><CardContent className="space-y-5"><div className="flex items-center justify-between gap-3 rounded-xl bg-muted/40 p-4"><div className="flex min-w-0 items-center gap-3"><Skeleton className="size-10 shrink-0 rounded-xl"/><div className="space-y-1"><Skeleton className="h-5 w-36"/><Skeleton className="h-4 w-60 max-w-full"/></div></div><Skeleton className="h-5 w-20 rounded-full"/></div><div className="grid gap-4 sm:grid-cols-2">{cashOpen?<div className="space-y-2"><Skeleton className="h-4 w-24"/><div className="space-y-2 rounded-xl bg-muted/40 px-4 py-3"><Skeleton className="h-8 w-32"/><Skeleton className="h-4 w-40"/></div></div>:<FieldSkeleton/>}<FieldSkeleton/></div><Skeleton className="h-10 w-full sm:w-32"/></CardContent></Card></>;
}
export function PosSkeleton(){
  return <><HeaderSkeleton/><Card><CardContent className="p-3 sm:p-4 lg:p-5"><div className="space-y-5"><StepperSkeleton steps={["Productos","Cliente y pagos","Confirmación"]}/><div className="grid gap-5 lg:grid-cols-2"><section className="space-y-4"><Skeleton className="h-11 w-full"/><Skeleton className="h-9 w-full"/><Skeleton className="h-5 w-72 max-w-full"/></section><Card className="h-fit border-0"><div className="flex items-center gap-2 px-5 pt-5 pb-3"><Skeleton className="size-4"/><Skeleton className="h-5 w-20"/><Skeleton className="size-5 rounded-full"/></div><CardContent><div className="flex min-h-72 flex-col items-center justify-center gap-2"><Skeleton className="size-10"/><Skeleton className="h-5 w-28"/><Skeleton className="h-4 w-52 max-w-full"/></div></CardContent></Card></div><StepActionsSkeleton/></div></CardContent></Card></>;
}
export function ImportsSkeleton(){
  return <><HeaderSkeleton actions={2}/><Card><SectionHeaderSkeleton/><CardContent><div className="space-y-6"><StepperSkeleton steps={["Archivo","Mapeo de columnas","Confirmación"]}/><div className="space-y-4"><div className="grid min-w-0 gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr))]">{Object.keys(importConfig).map(key=><div key={key} className="min-w-0 space-y-2 rounded-xl border bg-card p-4"><Skeleton className="size-5"/><Skeleton className="h-5 w-24"/><Skeleton className="h-4 w-full"/><Skeleton className="h-4 w-3/4"/></div>)}</div><div className="flex flex-col gap-3 rounded-2xl bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="space-y-1"><Skeleton className="h-5 w-32"/><Skeleton className="h-4 w-64 max-w-full"/></div><Skeleton className="h-9 w-40"/></div></div><div className="flex min-h-60 flex-col items-center justify-center rounded-2xl bg-muted/30 p-6"><Skeleton className="size-10"/><Skeleton className="mt-4 h-6 w-52 max-w-full"/><Skeleton className="my-2 h-5 w-40"/><Skeleton className="h-9 w-36"/></div></div></CardContent></Card></>;
}
export function SettingsSkeleton(){
  const {permissions}=useLoadingAccess();
  return <><HeaderSkeleton actions={1}/><Card><SectionHeaderSkeleton/><CardContent><div className="space-y-8">{[{count:4,grid:"sm:grid-cols-2"},{count:5,grid:"sm:grid-cols-2 xl:grid-cols-3"},{count:2,grid:"sm:grid-cols-2"}].map(({count,grid},i)=><section key={i} className="space-y-4 rounded-xl border p-4 sm:p-5"><div className="space-y-1"><Skeleton className="h-6 w-40"/><Skeleton className="h-4 w-72 max-w-full"/></div><div className={"grid gap-5 "+grid}>{Array.from({length:count},(_,j)=><FieldSkeleton key={j} height="h-10"/>)}</div></section>)}<div className="flex justify-end border-t pt-4">{permissions.includes("settings.update")&&<Skeleton className="h-9 w-36"/>}</div></div></CardContent></Card><div className="space-y-2 rounded-xl border bg-muted/40 p-4"><Skeleton className="h-5 w-44"/><Skeleton className="h-4 w-96 max-w-full"/></div></>;
}
