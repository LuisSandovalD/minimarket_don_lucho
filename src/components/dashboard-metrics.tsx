import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Metric = {
  label: string;
  value: string;
  caption: string;
  icon: LucideIcon;
  primary?: boolean;
};

export function DashboardMetrics({ metrics }: { metrics: Metric[] }) {
  return (
    <ul className="flex flex-wrap gap-5 lg:gap-6">
      {metrics.map(({ label, value, caption, icon: Icon, primary }) => (
        <li key={label} className="min-w-0 grow basis-52">
          <Card className={cn("h-full rounded-2xl shadow-sm", primary && "border-chart-1/35")}>
            <CardContent className="flex h-full flex-col gap-4 p-5 sm:gap-5 sm:p-6">
              <div className="flex items-center justify-between gap-4">
                <p className="min-w-0 text-sm font-medium leading-snug text-muted-foreground">{label}</p>
                <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground",
                  primary && "bg-chart-1/10 text-chart-1")}>
                  <Icon className="size-5" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-auto space-y-2">
                <p className="wrap-anywhere text-2xl leading-tight font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</p>
                <p className="text-sm leading-relaxed text-muted-foreground">{caption}</p>
              </div>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}
