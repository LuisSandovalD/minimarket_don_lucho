import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { header, headerBody, headerIcon, actionsGrid, actionCard, metricsGrid } from "../layout-classes";

export function LoadingPage({ children }: { children: ReactNode }) {
  return <div className="module-page" aria-busy="true"><span role="status" className="sr-only">Cargando contenido del módulo…</span><div className="module-page" aria-hidden="true">{children}</div></div>;
}
export function HeaderSkeleton({ actions = 0 }: { actions?: number }) {
  return <header className={header}><div className={headerBody}><div className={headerIcon}><Skeleton className="size-5"/></div><div className="min-w-0 space-y-1"><Skeleton className="h-8 w-48 max-w-full sm:h-9"/><Skeleton className="h-5 w-80 max-w-full"/></div></div>{actions>0&&<div className="flex flex-wrap items-center gap-2 sm:shrink-0">{Array.from({length:actions},(_,i)=><Skeleton key={i} className="h-9 w-28 rounded-lg"/>)}</div>}</header>;
}
export function ActionsSkeleton({ count }: { count: number }) {
  if (!count) return null;
  return <section className="space-y-3"><Skeleton className="h-5 w-28"/><div className={actionsGrid}>{Array.from({length:count},(_,i)=><div key={i} className={actionCard}><Skeleton className="size-10 shrink-0 rounded-lg"/><div className="min-w-0 flex-1 space-y-1"><Skeleton className="h-5 w-24 max-w-full"/><Skeleton className="h-4 w-full"/><Skeleton className="h-3 w-3/4"/></div><Skeleton className="mt-0.5 size-4 shrink-0"/></div>)}</div></section>;
}
export function SectionHeaderSkeleton() {
  return <CardHeader><Skeleton className="h-5 w-40 max-w-full"/><Skeleton className="h-5 w-72 max-w-full"/></CardHeader>;
}
export function FieldSkeleton({ className, height="h-9", hint=false }: {className?:string;height?:string;hint?:boolean}) {
  return <div className={cn("min-w-0 space-y-2",className)}><Skeleton className="h-4 w-24 max-w-full"/><Skeleton className={cn("w-full",height)}/>{hint&&<Skeleton className="h-4 w-4/5"/>}</div>;
}
export function SearchSkeleton() {
  return <div className="flex w-full min-w-0 flex-wrap items-center gap-2 rounded-xl border bg-card p-3"><Skeleton className="h-9 min-w-0 flex-1"/><Skeleton className="h-9 w-20"/></div>;
}
export function PaginationSkeleton() {
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3"><Skeleton className="h-4 w-60 max-w-full"/><div className="flex gap-2"><Skeleton className="h-9 w-20"/><Skeleton className="size-9"/><Skeleton className="h-9 w-20"/></div></div>;
}
export function TableSkeleton({ columns, rows=6, header=false, pagination=false, photo=false, avatar=false, exportActions=false }: {columns:string[];rows?:number;header?:boolean;pagination?:boolean;photo?:boolean;avatar?:boolean;exportActions?:boolean}) {
  return <Card className="rounded-2xl border shadow-sm">{header&&(exportActions?<CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3"><div className="space-y-2"><Skeleton className="h-5 w-40"/><Skeleton className="h-5 w-64 max-w-full"/></div><div className="flex gap-2"><Skeleton className="h-8 w-20"/><Skeleton className="h-8 w-20"/></div></CardHeader>:<SectionHeaderSkeleton/>)}<CardContent className="p-0"><Table><TableHeader><TableRow>{columns.map((label,i)=><TableHead key={i} className={i===0?"pl-6":undefined}>{label}</TableHead>)}</TableRow></TableHeader><TableBody>{Array.from({length:rows},(_,r)=><TableRow key={r}>{columns.map((label,c)=><TableCell key={c} className={c===0?"pl-6":undefined}><div className="flex items-center gap-3">{photo&&c===0&&<Skeleton className="size-16 shrink-0 rounded-xl"/>}{avatar&&label==="Usuario"&&<Skeleton className="size-8 shrink-0 rounded-full"/>}<div className="space-y-1"><Skeleton className={cn("h-4",c===0||label==="Producto"?"w-36":label==="Estado"?"w-20 rounded-full":"w-24")}/>{((photo&&c===0)||(avatar&&label==="Usuario"))&&<Skeleton className="h-3 w-20"/>}</div></div></TableCell>)}</TableRow>)}</TableBody></Table></CardContent>{pagination&&<div className="border-t p-3 sm:p-4"><PaginationSkeleton/></div>}</Card>;
}
export function StepperSkeleton({ steps }: {steps:string[]}) {
  return <div className="w-full min-w-0 rounded-xl border bg-muted/15 px-4 py-3 sm:px-5"><p className="mb-3 text-xs font-medium text-muted-foreground">Paso 1 de {steps.length}</p><ol className="grid grid-cols-2 gap-3 md:flex md:items-center">{steps.map((label,i)=><li key={label} className="flex min-w-0 flex-1 items-center gap-2"><Skeleton className="size-8 shrink-0 rounded-full"/><span className="min-w-0 break-words text-xs text-muted-foreground sm:text-sm">{label}</span>{i<steps.length-1&&<div className="hidden h-px flex-1 bg-border md:block"/>}</li>)}</ol></div>;
}
export function StepActionsSkeleton(){return <div className="flex justify-end border-t pt-4"><Skeleton className="h-9 w-28"/></div>;}
export function MetricSkeletons({ count }: {count:number}) {
  return <div className={metricsGrid}>{Array.from({length:count},(_,i)=><Card key={i} className="h-full"><CardContent className="flex h-full flex-col gap-4 p-4 sm:p-5"><div className="flex items-center justify-between gap-4"><Skeleton className="h-5 w-28 max-w-full"/><Skeleton className="size-10 shrink-0 rounded-xl"/></div><div className="mt-auto space-y-2"><Skeleton className="h-8 w-32 max-w-full"/><Skeleton className="h-4 w-36 max-w-full"/></div></CardContent></Card>)}</div>;
}
