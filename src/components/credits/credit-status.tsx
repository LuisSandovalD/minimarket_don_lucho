import { Badge } from "@/components/ui/badge";
import { accountStatus, type CollectionTotals } from "@/modules/credits/collection";

const labels = { paid: "Al día", overdue: "Vencido", today: "Vence hoy", soon: "Próximo", unscheduled: "Sin fecha", pending: "Pendiente" } as const;
export function CreditStatus({ balance, totals }: { balance: number; totals: CollectionTotals }) {
  const status = accountStatus(balance, totals);
  return <Badge variant="secondary" className={status==="overdue"?"bg-destructive/10 text-destructive":status==="today"||status==="soon"?"bg-amber-500/10 text-amber-700 dark:text-amber-400":status==="paid"?"bg-emerald-500/10 text-emerald-700 dark:text-emerald-400":"font-medium"}>{labels[status]}</Badge>;
}
