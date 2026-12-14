import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { money } from "@/lib/utils";

type Bar = { id: string; label: string; value: number; display: string };
type Point = { id: string; label: string; detail: string; sales: number; expenses: number };

export function RankedChart({ title, description, empty, rows, color = "bg-chart-1" }: {
  title: string; description: string; empty: string; rows: Bar[]; color?: string;
}) {
  const max = Math.max(1, ...rows.map(row => row.value));
  return (
    <Card className="min-w-0 shadow-sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length ? (
          <ul className="space-y-4">
            {rows.map(row => (
              <li key={row.id} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="min-w-0 break-words font-medium">{row.label}</span>
                  <span className="shrink-0 tabular-nums">{row.display}</span>
                </div>
                <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted">
                  <div className={`h-full rounded-full ${color}`} style={{ width: `${row.value / max * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="rounded-xl bg-muted/55 px-4 py-7 text-sm text-muted-foreground">{empty}</p>}
      </CardContent>
    </Card>
  );
}

export function DashboardTrend({ points, granularity, showSales, showExpenses }: {
  points: Point[]; granularity: "hour" | "day" | "week" | "month" | "year"; showSales: boolean; showExpenses: boolean;
}) {
  const series = [
    ...(showSales ? [{ key: "sales", title: "Ventas netas", color: "bg-chart-1" } as const] : []),
    ...(showExpenses ? [{ key: "expenses", title: "Gastos", color: "bg-chart-4" } as const] : [])
  ];
  const largest = Math.max(0, ...points.flatMap(point => series.map(item => point[item.key])));
  const step = 10 ** Math.floor(Math.log10(largest || 1));
  const top = Math.ceil(largest / step) * step;
  const labelStep = Math.max(1, Math.ceil(points.length / 8));
  const unit = { hour: "hora", day: "día", week: "semana", month: "mes", year: "año" }[granularity];
  return (
    <Card className="min-w-0 shadow-sm">
      <CardHeader>
        <CardTitle>{showSales && showExpenses ? "Evolución de ventas y gastos" : showSales ? "Evolución de ventas" : "Evolución de gastos"}</CardTitle>
        <CardDescription>Importes por {unit} en soles. Las ventas se muestran después de devoluciones.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {largest > 0 ? (
          <>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {series.map(item => (
                <li key={item.key} className="flex items-center gap-2">
                  <span className={`size-2.5 rounded-sm ${item.color}`} />{item.title}
                </li>
              ))}
            </ul>
            <div aria-hidden="true" className="overflow-x-auto pb-1">
              <div className="flex min-w-[32rem] gap-3">
                <div className="flex h-40 shrink-0 flex-col justify-between text-right text-xs tabular-nums text-muted-foreground">
                  <span>{money(top)}</span><span>{money(top / 2)}</span><span>{money(0)}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="relative h-40 border-y border-border">
                    <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
                    <div className="relative grid h-full" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
                      {points.map(point => (
                        <div key={point.id} className="flex h-full items-end justify-center gap-0.5 px-0.5"
                          title={`${point.detail} · ${series.map(item => `${item.title}: ${money(point[item.key])}`).join(" · ")}`}>
                          {series.map(item => (
                            <div key={item.key} className={`w-full max-w-8 rounded-t-sm ${item.color}`}
                              style={{ height: `${point[item.key] / top * 100}%` }} />
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="relative mt-2 h-5 text-xs text-muted-foreground">
                    {points.map((point, index) => index % labelStep === 0 && (
                      <span key={point.id} className="absolute whitespace-nowrap"
                        style={{ left: `${(index + 0.5) / points.length * 100}%`, transform: index === 0 ? "none" : "translateX(-50%)" }}>
                        {point.label}{granularity === "hour" && ":00"}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <details className="rounded-lg border border-border text-sm">
              <summary className="cursor-pointer px-4 py-2.5 font-medium">Ver importes por {unit}</summary>
              <div className="max-h-64 overflow-auto px-4 pb-3">
                <table className="w-full text-left tabular-nums">
                  <thead><tr>
                    <th scope="col" className="py-2">Período</th>
                    {series.map(item => <th key={item.key} scope="col" className="py-2 text-right">{item.title}</th>)}
                  </tr></thead>
                  <tbody>
                    {points.map(point => (
                      <tr key={point.id} className="border-t border-border">
                        <th scope="row" className="py-1.5 font-normal">{point.detail}</th>
                        {series.map(item => <td key={item.key} className="py-1.5 text-right">{money(point[item.key])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : <p className="rounded-xl bg-muted/55 px-4 py-7 text-sm text-muted-foreground">Sin movimientos en el período seleccionado.</p>}
      </CardContent>
    </Card>
  );
}
