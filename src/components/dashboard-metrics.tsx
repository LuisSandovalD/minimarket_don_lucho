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
    <ul className="panel-stagger grid min-w-0 gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr))]">
      {metrics.map(({ label, value, caption, icon: Icon, primary }) => (
        <li key={label} className="min-w-0">
          <Card className={cn("panel-surface h-full rounded-2xl border shadow-sm", primary && "panel-hero border-foreground/25")}>
            <CardContent className="flex h-full flex-col gap-4 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-4">
                <p className="min-w-0 text-sm font-medium leading-snug text-muted-foreground">{label}</p>
                <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground",
                  primary && "bg-primary text-primary-foreground")}>
                  <Icon className="size-5" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-auto space-y-2">
                <p className="wrap-anywhere text-2xl leading-tight font-semibold tracking-tight tabular-nums">{value}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">{caption}</p>
              </div>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}
