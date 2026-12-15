import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function ModuleHeader({ title, description, icon: Icon, actions }: {
  title: string; description: ReactNode; icon: LucideIcon; actions?: ReactNode;
}) {
  return (
    <header className="panel-intro flex min-w-0 flex-col gap-4 border-b pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3 sm:gap-4">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border bg-card text-muted-foreground sm:size-12">
          <Icon className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-1">
          <h1 className="break-words text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
    </header>
  );
}
