import { AlertTriangle, Banknote, CalendarClock, CalendarDays, Wallet, WalletCards } from "lucide-react";
import { DashboardMetrics } from "@/components/dashboard-metrics";
import { money } from "@/lib/utils";
import { decimal } from "@/modules/credits/collection";
import type { CollectionSummary, CreditAccount } from "@/modules/credits/data";

const format = (amount: number) => money(decimal(amount));

export function CreditSummary({ summary }: { summary: CollectionSummary }) {
  return <DashboardMetrics metrics={[
    { label: "Total por cobrar", value: format(summary.balance), caption: `${summary.debtors} clientes con deuda`, icon: Wallet, primary: true, href: "/credits?status=pending" },
    { label: "Vencido", value: format(summary.overdue), caption: `${summary.overdueCount} clientes`, icon: AlertTriangle, href: "/credits?status=overdue" },
    { label: "Vence hoy", value: format(summary.today), caption: `${summary.todayCount} clientes`, icon: CalendarClock, href: "/credits?status=today" },
    { label: "Próximos 7 días", value: format(summary.soon), caption: `${summary.soonCount} clientes`, icon: CalendarDays, href: "/credits?status=soon" }
  ]}/>;
}

export function CreditDetailSummary({ account, paidTotal }: { account: CreditAccount; paidTotal: number }) {
  return <DashboardMetrics metrics={[
    { label: "Saldo pendiente", value: format(account.balance), caption: "Deuda actual del cliente", icon: Wallet, primary: true },
    { label: "Abonos registrados", value: format(paidTotal), caption: "Total histórico de pagos", icon: Banknote },
    { label: "Monto vencido", value: format(account.totals.overdue), caption: "Saldo fuera de plazo", icon: AlertTriangle },
    { label: "Límite de crédito", value: format(account.limit), caption: "Límite autorizado", icon: WalletCards }
  ]}/>;
}
