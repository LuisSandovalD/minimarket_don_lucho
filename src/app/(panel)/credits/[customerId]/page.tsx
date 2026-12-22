import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, UserRound } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateTime, money } from "@/lib/utils";
import { PAYMENT_LABELS } from "@/lib/payment-methods";
import { ModuleHeader } from "@/components/panel/module-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreditPaymentDialog, CreditScheduleDialog } from "@/components/credits/credit-actions";
import { CreditStatus } from "@/components/credits/credit-status";
import { cents, decimal, dateKey, formatDue, frequencyLabels, limaDay, outstanding } from "@/modules/credits/collection";
import { loadCreditDetail } from "@/modules/credits/data";

export const dynamic = "force-dynamic";
const fmt = (amount: number) => money(decimal(amount));
const movementLabels: Record<string,string> = { CHARGE:"Fiado", PAYMENT:"Abono", ADJUSTMENT:"Ajuste", CANCELLATION:"Anulación / devolución" };

export default async function CreditDetailPage({ params, searchParams }: { params: Promise<{ customerId: string }>; searchParams: Promise<{ page?: string }> }) {
  const actor = await requirePermission("credits.view");
  const { customerId } = await params;
  const requested = Number((await searchParams).page);
  const today = limaDay();
  const canPay = actor.permissions.includes("credits.receive_payment");
  const [detail,cash] = await Promise.all([loadCreditDetail(customerId,Number.isSafeInteger(requested)?Math.max(1,requested):1,today),canPay?db.cashSession.findFirst({where:{userId:actor.id,status:"OPEN"},select:{id:true}}):null]);
  if (!detail) notFound();
  const {account,sales,movements,currentPage,totalPages,paidTotal,count} = detail;
  const debts=sales.map(s=>({...s,outstanding:outstanding(s)})).filter(s=>s.outstanding>0);
  const canSchedule=actor.permissions.includes("credits.adjust")&&account.active;
  return <div className="module-page">
    <div><Button variant="ghost" size="sm" asChild><Link href="/credits"><ArrowLeft className="size-4"/>Volver a Créditos</Link></Button></div>
    <ModuleHeader title={account.name} description={[account.document,account.phone].filter(Boolean).join(" · ")||"Cuenta corriente del cliente"} icon={UserRound} actions={<div className="flex flex-wrap gap-2">{canSchedule&&<CreditScheduleDialog customerId={customerId} name={account.name} frequency={account.frequency}/>} {canPay&&account.balance>0&&<CreditPaymentDialog customerId={customerId} name={account.name} balance={account.balance} cashOpen={!!cash}/>}</div>}/>
    {canPay&&account.balance>0&&!cash&&<p className="rounded-lg border p-3 text-sm text-muted-foreground">Abre caja antes de registrar un pago.{actor.permissions.includes("cash.view")&&<> <Link href="/cash" className="font-medium underline">Ir a caja</Link></>}</p>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
      {title:"Saldo pendiente",value:fmt(account.balance)},
      {title:"Abonos registrados (histórico)",value:fmt(paidTotal)},
      {title:"Monto vencido",value:fmt(account.totals.overdue)},
      {title:"Límite de crédito",value:fmt(account.limit)}
    ].map(x=><Card className="panel-surface rounded-2xl border shadow-sm" key={x.title}><CardContent><p className="text-sm text-muted-foreground">{x.title}</p><p className="mt-2 text-xl font-semibold tabular-nums">{x.value}</p></CardContent></Card>)}</div>
    <Card className="panel-surface rounded-2xl border shadow-sm"><CardContent className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><CalendarDays className="size-6 text-muted-foreground"/><div><p className="font-medium">{frequencyLabels[account.frequency]}</p><p className="text-sm text-muted-foreground">Próximo cobro pendiente: {account.totals.nextDue?formatDue(account.totals.nextDue):"Sin fecha asignada"}</p></div></div><CreditStatus balance={account.balance} totals={account.totals}/></CardContent></Card>
    {account.balance>0&&account.totals.outstanding!==account.balance&&<p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">El saldo de la cuenta no coincide con los fiados disponibles. Revisa el historial antes de cobrar.</p>}
    <Card className="panel-surface rounded-2xl border shadow-sm"><CardHeader><CardTitle className="text-base">Fiados pendientes</CardTitle><CardDescription>Los abonos se aplican a las ventas más antiguas primero.</CardDescription></CardHeader><CardContent><div className="overflow-x-auto rounded-xl border"><Table><TableHeader><TableRow><TableHead>Venta</TableHead><TableHead>Fecha de venta</TableHead><TableHead>Fecha de cobro</TableHead><TableHead className="text-right">Fiado original</TableHead><TableHead className="text-right">Saldo</TableHead></TableRow></TableHeader><TableBody>{debts.length?debts.map(s=>{const due=dateKey(s.collectionDue?.dueDate);return <TableRow key={s.id}><TableCell className="font-medium">{s.code}</TableCell><TableCell>{dateTime(s.createdAt)}</TableCell><TableCell className={due&&due<today?"font-medium text-destructive":"text-muted-foreground"}>{formatDue(due)}{due&&due<today?" · Vencido":due===today?" · Hoy":""}</TableCell><TableCell className="text-right">{money(s.creditAmount.toString())}</TableCell><TableCell className="text-right font-semibold">{fmt(s.outstanding)}</TableCell></TableRow>}):<TableRow><TableCell colSpan={5} className="p-8 text-center text-muted-foreground">No hay fiados pendientes.</TableCell></TableRow>}</TableBody></Table></div></CardContent></Card>
    <Card className="panel-surface rounded-2xl border shadow-sm"><CardHeader><CardTitle className="text-base">Historial de abonos y movimientos</CardTitle><CardDescription>Consulta el importe registrado y el saldo resultante en cada movimiento. Los abonos históricos no se confunden con la deuda actual.</CardDescription></CardHeader><CardContent className="space-y-4"><div className="overflow-x-auto rounded-xl border"><Table><TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Movimiento</TableHead><TableHead>Detalle / método</TableHead><TableHead className="text-right">Saldo anterior</TableHead><TableHead className="text-right">Importe</TableHead><TableHead className="text-right">Saldo resultante</TableHead><TableHead>Registrado por</TableHead></TableRow></TableHeader><TableBody>{movements.length?movements.map(m=>{const amount=cents(m.amount),after=cents(m.balanceAfter);return <TableRow key={m.id}><TableCell className="whitespace-nowrap">{dateTime(m.createdAt)}</TableCell><TableCell className="font-medium">{movementLabels[m.type]??m.type}</TableCell><TableCell className="max-w-64 whitespace-normal">{m.method&&<p>{PAYMENT_LABELS[m.method]??m.method}</p>}<p className="text-xs text-muted-foreground">{m.notes||"—"}</p></TableCell><TableCell className="text-right tabular-nums">{fmt(after-amount)}</TableCell><TableCell className="text-right font-medium tabular-nums">{amount<0?"−":"+"}{fmt(Math.abs(amount))}</TableCell><TableCell className="text-right font-semibold tabular-nums">{fmt(after)}</TableCell><TableCell>{m.user.name}</TableCell></TableRow>}):<TableRow><TableCell colSpan={7} className="p-8 text-center text-muted-foreground">Aún no hay movimientos.</TableCell></TableRow>}</TableBody></Table></div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground"><span>{count} movimientos · Página {currentPage} de {totalPages}</span><div className="flex gap-2">{currentPage>1&&<Button variant="outline" size="sm" asChild><Link href={`?page=${currentPage-1}`}>Anterior</Link></Button>}{currentPage<totalPages&&<Button variant="outline" size="sm" asChild><Link href={`?page=${currentPage+1}`}>Siguiente</Link></Button>}</div></div></CardContent></Card>
  </div>;
}
