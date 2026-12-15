import { header, headerBody, headerIcon } from "./layout-classes";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function ModuleHeader({ title, description, icon: Icon, actions }: {
  title: string; description: ReactNode; icon: LucideIcon; actions?: ReactNode;
}) {
  return (
    <header className={`panel-intro ${header}`}>
      <div className={headerBody}>
        <div className={headerIcon}>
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
