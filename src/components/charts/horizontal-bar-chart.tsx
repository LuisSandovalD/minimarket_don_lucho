import { ChartCard, type ChartCardLabels } from "./chart-card";

type Bar = { id: string; label: string; value: number; display: string };

export function HorizontalBarChart({ rows, color = "bg-chart-1", ...labels }: ChartCardLabels & {
  rows: Bar[]; color?: string;
}) {
  const max = Math.max(0, ...rows.map(row => row.value));
  return (
    <ChartCard {...labels} isEmpty={max <= 0}>
      <ul className="space-y-4">
        {rows.map(row => (
          <li key={row.id} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <span className="min-w-0 break-words font-medium">{row.label}</span>
              <span className="shrink-0 tabular-nums">{row.display}</span>
            </div>
            <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted">
              <div className={`panel-bar h-full rounded-full ${color}`} style={{ width: `${max > 0 ? Math.max(0, row.value) / max * 100 : 0}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}
