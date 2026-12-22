import { AlertTriangle, CalendarClock, CalendarDays } from "lucide-react";
import { ModuleActions } from "@/components/panel/module-actions";
import { money } from "@/lib/utils";
import { decimal } from "@/modules/credits/collection";
import type { CollectionSummary } from "@/modules/credits/data";

export function CreditAlerts({ summary }: { summary: CollectionSummary }) {
  const format = (amount: number) => money(decimal(amount));
  const actions = [
    { label: "Deudas vencidas", description: `${summary.overdueCount} clientes · ${format(summary.overdue)}`, href: "/credits?status=overdue", icon: AlertTriangle, visible: summary.overdueCount > 0 },
    { label: "Vencen hoy", description: `${summary.todayCount} clientes · ${format(summary.today)}`, href: "/credits?status=today", icon: CalendarClock, visible: summary.todayCount > 0 },
    { label: "Próximos 7 días", description: `${summary.soonCount} clientes · ${format(summary.soon)}`, href: "/credits?status=soon", icon: CalendarDays, visible: summary.soonCount > 0 }
  ].filter(action => action.visible);
  return <ModuleActions actions={actions} title="Alertas de cobro"/>;
}
