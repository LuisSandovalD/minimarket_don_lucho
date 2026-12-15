import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ChartCard, type ChartCardLabels } from "./chart-card";

type Point = { id: string; label: string; detail: string };
type ColumnSeries<T> = { id: string; label: string; color: string; value: (point: T) => number };

export function ColumnChart<T extends Point>({ points, series, formatValue, detailHeading, detailLabel, ...labels }: ChartCardLabels & {
  points: T[];
  series: ColumnSeries<T>[];
  formatValue: (value: number) => string;
  detailHeading: string;
  detailLabel: string;
}) {
  const largest = points.reduce((max, point) => Math.max(max, ...series.map(item => item.value(point))), 0);
  const step = 10 ** Math.floor(Math.log10(largest || 1));
  const top = Math.ceil(largest / step) * step || 1;
  const labelStep = Math.max(1, Math.ceil(points.length / 8));

  return (
    <ChartCard {...labels} isEmpty={largest <= 0}>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {series.map(item => (
          <li key={item.id} className="flex items-center gap-2">
            <span aria-hidden="true" className={`size-2.5 rounded-sm ${item.color}`} />{item.label}
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className="overflow-x-auto pb-1">
        <div className="flex min-w-[28rem] gap-3">
          <div className="flex h-48 shrink-0 flex-col justify-between text-right text-xs tabular-nums text-muted-foreground">
            <span>{formatValue(top)}</span><span>{formatValue(top / 2)}</span><span>{formatValue(0)}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative h-48 border-y border-border">
              <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
              <div className="relative grid h-full" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
                {points.map(point => (
                  <div key={point.id} className="flex h-full items-end justify-center gap-0.5 px-0.5"
                    title={`${point.detail} · ${series.map(item => `${item.label}: ${formatValue(item.value(point))}`).join(" · ")}`}>
                    {series.map(item => (
                      <div key={item.id} className={`panel-column w-full max-w-8 rounded-t-md ${item.color}`}
                        style={{ height: `${Math.max(0, item.value(point)) / top * 100}%` }} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="relative mt-2 h-5 text-xs text-muted-foreground">
              {points.map((point, index) => index % labelStep === 0 && (
                <span key={point.id} className="absolute whitespace-nowrap"
                  style={{ left: `${(index + 0.5) / points.length * 100}%`, transform: index === 0 ? "none" : "translateX(-50%)" }}>
                  {point.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
      <details className="rounded-lg border border-border text-sm">
        <summary className="cursor-pointer px-4 py-2.5 font-medium">{detailLabel}</summary>
        <div className="max-h-64 overflow-auto px-4 pb-3">
          <Table className="tabular-nums">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{detailHeading}</TableHead>
                {series.map(item => <TableHead key={item.id} scope="col" className="text-right">{item.label}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {points.map(point => (
                <TableRow key={point.id}>
                  <TableHead scope="row" className="normal-case">{point.detail}</TableHead>
                  {series.map(item => <TableCell key={item.id} className="text-right">{formatValue(item.value(point))}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </details>
    </ChartCard>
  );
}
