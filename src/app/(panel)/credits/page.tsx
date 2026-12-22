import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, Wallet } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { money } from "@/lib/utils";
import { ModuleHeader } from "@/components/panel/module-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreditPaymentDialog } from "@/components/credits/credit-actions";
import { CreditSummary } from "@/components/credits/credit-summary";
import { CreditStatus } from "@/components/credits/credit-status";
import { collectionStatuses, decimal, formatDue, frequencies, frequencyLabels, type CollectionFrequency, type CollectionStatus } from "@/modules/credits/collection";
import { filterAccounts, loadAccounts, summarizeAccounts, type AccountFilters } from "@/modules/credits/data";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;
const statusLabels: Record<CollectionStatus,string> = { pending:"Con deuda pendiente", all:"Todos los clientes", overdue:"Vencidos", today:"Vencen hoy", soon:"Próximos 7 días", unscheduled:"Pendientes sin fecha / por revisar", paid:"Sin deuda" };
const fmt = (c: number) => money(decimal(c));
const selectClass = "h-9 w-full rounded-md border bg-background px-2 text-sm";
type SearchParams = Record<string,string|string[]|undefined>;
const first = (v: string|string[]|undefined) => typeof v==="string"?v:"";

export default async function CreditsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const actor = await requirePermission("credits.view");
  const raw = await searchParams;
  const status = collectionStatuses.includes(first(raw.status) as CollectionStatus) ? first(raw.status) as CollectionStatus : "pending";
  const frequency = frequencies.includes(first(raw.frequency) as CollectionFrequency) ? first(raw.frequency) as CollectionFrequency : "all";
  const sort = first(raw.sort)==="name"?"name":first(raw.sort)==="due"?"due":"debt";
  const filters: AccountFilters = { q: first(raw.q).trim().slice(0,120), status, frequency, sort };
  const canPay = actor.permissions.includes("credits.receive_payment");
  const [accounts, cash] = await Promise.all([loadAccounts(), canPay ? db.cashSession.findFirst({where:{userId:actor.id,status:"OPEN"},select:{id:true}}) : null]);
  const summary = summarizeAccounts(accounts), filtered = filterAccounts(accounts, filters);
  const pages = Math.max(1, Math.ceil(filtered.length/PAGE_SIZE));
  const requested = Number(first(raw.page));
  const page = Number.isSafeInteger(requested)?Math.min(pages,Math.max(1,requested)):1;
  const rows = filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);
  function pageHref(n: number) { const params=new URLSearchParams({...filters,page:String(n)}); return "/credits?"+params.toString(); }
  return <div className="module-page">
    <ModuleHeader title="Fiados y créditos" description="Controla las cuentas de clientes, los abonos y las fechas de cobro." icon={Wallet}/>
    <CreditSummary summary={summary}/>
    {canPay&&!cash&&<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/25 p-4 text-sm"><p>Necesitas una caja abierta para registrar abonos.</p>{actor.permissions.includes("cash.view")&&<Button asChild variant="outline" size="sm"><Link href="/cash">Ir a caja</Link></Button>}</div>}
    <Card className="panel-surface rounded-2xl border shadow-sm">
      <CardHeader><CardTitle className="text-base">Cuentas de clientes</CardTitle><CardDescription>Los saldos se actualizan con cada abono. Configura los calendarios desde el detalle del cliente.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <form method="get" action="/credits" className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(180px,1.5fr)_minmax(170px,1fr)_minmax(155px,1fr)_minmax(130px,0.8fr)_auto]">
          <div className="space-y-1.5"><Label htmlFor="credit-q">Buscar cliente</Label><Input id="credit-q" name="q" defaultValue={filters.q} placeholder="Nombre, DNI, RUC o teléfono" maxLength={120}/></div>
          <div className="space-y-1.5"><Label htmlFor="credit-state">Estado</Label><select id="credit-state" name="status" defaultValue={status} className={selectClass}>{Object.entries(statusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div>
          <div className="space-y-1.5"><Label htmlFor="credit-frequency">Calendario</Label><select id="credit-frequency" name="frequency" defaultValue={frequency} className={selectClass}><option value="all">Todos</option>{frequencies.map(v=><option key={v} value={v}>{frequencyLabels[v]}</option>)}</select></div>
          <div className="space-y-1.5"><Label htmlFor="credit-sort">Ordenar</Label><select id="credit-sort" name="sort" defaultValue={sort} className={selectClass}><option value="debt">Mayor deuda</option><option value="due">Fecha de cobro</option><option value="name">Nombre</option></select></div>
          <div className="flex gap-2"><Button type="submit"><Search className="size-4"/>Filtrar</Button><Button variant="outline" asChild><Link href="/credits">Limpiar</Link></Button></div>
        </form>
        <div className="overflow-x-auto rounded-xl border">
          <Table><TableHeader><TableRow className="hover:bg-transparent"><TableHead>Cliente</TableHead><TableHead>Calendario / fecha de cobro</TableHead><TableHead className="text-right">Saldo pendiente</TableHead><TableHead className="text-right">Vencido</TableHead><TableHead>Estado</TableHead><TableHead className="text-right">Acciones</TableHead></TableRow></TableHeader>
            <TableBody>{rows.length?rows.map(row=><TableRow key={row.id}>
              <TableCell className="min-w-44 max-w-72 whitespace-normal"><Link href={`/credits/${row.id}`} className="font-medium hover:underline">{row.name}</Link><div className="mt-0.5 text-xs text-muted-foreground">{[row.document,row.phone].filter(Boolean).join(" · ")||"Sin documento ni teléfono"}{!row.active?" · Inactivo":""}</div></TableCell>
              <TableCell className="min-w-40 whitespace-normal"><p className="text-sm">{frequencyLabels[row.frequency]}</p><p className="mt-0.5 text-xs text-muted-foreground">{row.totals.nextDue?formatDue(row.totals.nextDue):row.balance>0?"Sin fecha de cobro":"—"}</p></TableCell>
              <TableCell className="text-right font-semibold tabular-nums">{fmt(row.balance)}</TableCell>
              <TableCell className={`text-right tabular-nums ${row.totals.overdue?"font-medium text-destructive":"text-muted-foreground"}`}>{row.totals.overdue?fmt(row.totals.overdue):"—"}</TableCell>
              <TableCell><CreditStatus balance={row.balance} totals={row.totals}/></TableCell>
              <TableCell><div className="flex justify-end gap-2"><Button size="sm" variant="outline" asChild><Link href={`/credits/${row.id}`}>Detalle</Link></Button>{canPay&&row.balance>0&&<CreditPaymentDialog customerId={row.id} name={row.name} balance={row.balance} cashOpen={!!cash}/>}</div></TableCell>
            </TableRow>):<TableRow><TableCell colSpan={6}><div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center"><Wallet className="size-8 text-muted-foreground/40"/><p className="font-medium">No hay cuentas que coincidan</p><p className="text-sm text-muted-foreground">Cambia los filtros o selecciona Todos los clientes.</p></div></TableCell></TableRow>}</TableBody>
          </Table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground"><span>{filtered.length ? `${(page-1)*PAGE_SIZE+1}–${Math.min(page*PAGE_SIZE,filtered.length)} de ${filtered.length} clientes` : "0 clientes"}</span><div className="flex items-center gap-2">{page>1?<Button variant="outline" size="sm" asChild><Link href={pageHref(page-1)}><ChevronLeft className="size-4"/>Anterior</Link></Button>:<Button variant="outline" size="sm" disabled><ChevronLeft className="size-4"/>Anterior</Button>}<span>Página {page} de {pages}</span>{page<pages?<Button variant="outline" size="sm" asChild><Link href={pageHref(page+1)}>Siguiente<ChevronRight className="size-4"/></Link></Button>:<Button variant="outline" size="sm" disabled>Siguiente<ChevronRight className="size-4"/></Button>}</div></div>
      </CardContent>
    </Card>
  </div>;
}
