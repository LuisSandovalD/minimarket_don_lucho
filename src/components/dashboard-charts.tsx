import { ColumnChart } from "@/components/charts/column-chart";
import { money } from "@/lib/utils";
import type { DashboardPeriod } from "@/modules/dashboard/period";

type Point = { id: string; label: string; detail: string; sales: number; expenses: number };

export function DashboardTrend({ points, granularity, showSales, showExpenses }: {
  points: Point[]; granularity: DashboardPeriod["granularity"]; showSales: boolean; showExpenses: boolean;
}) {
  const unit = { hour: "hora", day: "día", week: "semana", month: "mes", year: "año" }[granularity];
  return (
    <ColumnChart
      title={showSales && showExpenses ? "Evolución de ventas y gastos" : showSales ? "Evolución de ventas" : "Evolución de gastos"}
      description={`Importes por ${unit} en soles.${showSales ? " Las ventas se muestran después de devoluciones." : ""}`}
      empty="Sin movimientos en el período seleccionado."
      points={granularity === "hour" ? points.map(point => ({ ...point, label: point.detail })) : points}
      series={[
        ...(showSales ? [{ id: "sales", label: "Ventas netas", color: "bg-foreground/80", value: (point: Point) => point.sales }] : []),
        ...(showExpenses ? [{ id: "expenses", label: "Gastos", color: "bg-muted-foreground/60", value: (point: Point) => point.expenses }] : [])
      ]}
      formatValue={money} detailHeading="Período" detailLabel={`Ver importes por ${unit}`}
    />
  );
}
