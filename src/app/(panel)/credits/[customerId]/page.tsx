import { notFound } from "next/navigation";
import { CalendarDays, UserRound } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { ModuleHeader } from "@/components/panel/module-header";
import { BackToModule } from "@/components/back-to-module";
import { Card, CardContent } from "@/components/ui/card";
import { PanelPagination } from "@/components/ui/pagination";
import { CreditPaymentDialog } from "@/components/credits/credit-payment-dialog";
import { CreditScheduleDialog } from "@/components/credits/credit-schedule-dialog";
import { CreditDetailSummary } from "@/components/credits/credit-summary";
import { CreditStatus } from "@/components/credits/credit-status";
import { CreditCashNotice } from "@/components/credits/credit-cash-notice";
import { CreditPendingSales } from "@/components/credits/credit-pending-sales";
import { CreditHistory } from "@/components/credits/credit-history";
import { formatDue, frequencyLabels, limaDay } from "@/modules/credits/collection";
import { CREDIT_HISTORY_PAGE_SIZE, loadCreditDetail } from "@/modules/credits/data";

export const dynamic = "force-dynamic";

export default async function CreditDetailPage({ params, searchParams }: { params: Promise<{ customerId: string }>; searchParams: Promise<{ page?: string }> }) {
  const actor = await requirePermission("credits.view");
  const { customerId } = await params;
  const requested = Number((await searchParams).page);
  const today = limaDay();
  const canPay = actor.permissions.includes("credits.receive_payment");
  const [detail, cash] = await Promise.all([
    loadCreditDetail(customerId, Number.isSafeInteger(requested) ? Math.max(1, requested) : 1, today),
    canPay ? db.cashSession.findFirst({ where: { userId: actor.id, status: "OPEN" }, select: { id: true } }) : null
  ]);
  if (!detail) notFound();
  const { account, sales, movements, currentPage, paidTotal, count } = detail;
  const canSchedule = actor.permissions.includes("credits.adjust") && account.active;

  return (
    <div className="module-page">
      <BackToModule href="/credits" label="Créditos"/>
      <ModuleHeader title={account.name} description={[account.document, account.phone].filter(Boolean).join(" · ") || "Cuenta corriente del cliente"} icon={UserRound}
        actions={<div className="flex flex-wrap gap-2">
          {canSchedule && <CreditScheduleDialog customerId={customerId} name={account.name} frequency={account.frequency}/>}
          {canPay && account.balance > 0 && <CreditPaymentDialog customerId={customerId} name={account.name} balance={account.balance} cashOpen={!!cash}/>}
        </div>}/>
      {canPay && account.balance > 0 && !cash && <CreditCashNotice canViewCash={actor.permissions.includes("cash.view")}/>}
      <CreditDetailSummary account={account} paidTotal={paidTotal}/>
      <Card className="panel-surface min-w-0 rounded-2xl border shadow-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"><CalendarDays className="size-5" aria-hidden="true"/></div>
            <div className="min-w-0"><p className="font-medium">{frequencyLabels[account.frequency]}</p><p className="text-sm text-muted-foreground">Próximo cobro pendiente: {account.totals.nextDue ? formatDue(account.totals.nextDue) : "Sin fecha asignada"}</p></div>
          </div>
          <CreditStatus balance={account.balance} totals={account.totals}/>
        </CardContent>
      </Card>
      {account.balance > 0 && account.totals.outstanding !== account.balance && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">El saldo de la cuenta no coincide con los fiados disponibles. Revisa el historial antes de cobrar.</p>}
      <CreditPendingSales sales={sales} today={today}/>
      <CreditHistory movements={movements}/>
      <PanelPagination page={currentPage} total={count} pageSize={CREDIT_HISTORY_PAGE_SIZE} href={n => `/credits/${customerId}?page=${n}`}/>
    </div>
  );
}
