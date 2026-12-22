import Link from "next/link";
import { AlertTriangle, CalendarClock, CalendarDays, Wallet } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/utils";
import { decimal } from "@/modules/credits/collection";
import type { CollectionSummary } from "@/modules/credits/data";

export function CreditSummary({ summary }: { summary: CollectionSummary }) {
  const metrics = [
    { title: "Total por cobrar", amount: summary.balance, count: `${summary.debtors} clientes con deuda`, icon: Wallet, status: "pending" },
    { title: "Vencido", amount: summary.overdue, count: `${summary.overdueCount} clientes`, icon: AlertTriangle, status: "overdue" },
    { title: "Vence hoy", amount: summary.today, count: `${summary.todayCount} clientes`, icon: CalendarClock, status: "today" },
    { title: "Próximos 7 días", amount: summary.soon, count: `${summary.soonCount} clientes`, icon: CalendarDays, status: "soon" }
  ];
  return <section aria-label="Resumen de cobros" className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(({ title, amount, count, icon: Icon, status })=><Card key={status} className="panel-surface min-w-0 rounded-2xl border shadow-sm"><CardContent className="space-y-2 px-4"><div className="flex items-center justify-between gap-2"><p className="text-sm font-medium text-muted-foreground">{title}</p><Icon className="size-4 shrink-0 text-muted-foreground"/></div><p className={`text-xl font-semibold tabular-nums ${status==="overdue"&&amount?"text-destructive":""}`}>{money(decimal(amount))}</p><div className="flex flex-wrap items-center justify-between gap-1"><span className="text-xs text-muted-foreground">{count}</span><Button variant="ghost" size="sm" asChild><Link href={`/credits?status=${status}`}>Ver</Link></Button></div></CardContent></Card>)}</section>;
}

export function CreditAlerts({ summary }: { summary: CollectionSummary }) {
  if (!summary.overdueCount && !summary.todayCount && !summary.soonCount) return null;
  return <section aria-label="Alertas de cobro" className="flex flex-col gap-3 rounded-2xl border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between">
    <div><div className="flex items-center gap-2"><CalendarClock className="size-5 text-muted-foreground"/><h2 className="font-semibold">Alertas de cobro</h2></div><p className="mt-1 text-sm text-muted-foreground">Clientes con cuotas pendientes según su calendario de pago.</p></div>
    <div className="flex flex-wrap gap-2">
      {!!summary.overdueCount&&<Button variant="outline" size="sm" asChild><Link href="/credits?status=overdue">{summary.overdueCount} vencidos · {money(decimal(summary.overdue))}</Link></Button>}
      {!!summary.todayCount&&<Button size="sm" asChild><Link href="/credits?status=today">{summary.todayCount} vencen hoy · {money(decimal(summary.today))}</Link></Button>}
      {!!summary.soonCount&&<Button variant="outline" size="sm" asChild><Link href="/credits?status=soon">{summary.soonCount} próximos</Link></Button>}
    </div>
  </section>;
}
