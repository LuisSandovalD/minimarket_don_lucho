import { actionsGrid, actionCard } from "./layout-classes";
import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";

type ModuleAction = { label: string; description: string; href: string; icon: LucideIcon };
export function ModuleActions({ actions, title }: { actions: ModuleAction[]; title?: string }) {
  if (!actions.length) return null;
  return (
    <section aria-label={title ?? "Accesos del módulo"} className="space-y-3">
      <h2 className="text-sm font-semibold">{title ?? "Accesos rápidos"}</h2>
      <div className={`panel-stagger ${actionsGrid}`}>
        {actions.map(({ label, description, href, icon: Icon }) => (
          <Link key={href} href={href} className={`panel-surface group ${actionCard} focus-visible:outline-2`}>
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><Icon aria-hidden="true" className="size-5" /></div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="break-words text-sm font-semibold">{label}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
            </div>
            <ArrowUpRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none" />
          </Link>
        ))}
      </div>
    </section>
  );
}

