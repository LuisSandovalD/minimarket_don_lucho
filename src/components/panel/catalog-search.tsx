import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
export function CatalogSearch({ query, placeholder }: { query: string; placeholder: string }) {
  return <form method="get" className="flex w-full min-w-0 flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true"/>
      <Input key={query} name="q" aria-label={placeholder} defaultValue={query} placeholder={placeholder} className="w-full bg-background pl-9"/>
    </div>
    <Button type="submit" variant="outline">Buscar</Button>
  </form>;
}
