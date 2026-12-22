import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { frequencies, frequencyLabels, type CollectionStatus } from "@/modules/credits/collection";
import type { AccountFilters } from "@/modules/credits/data";

const statusLabels: Record<CollectionStatus, string> = {
  pending: "Con deuda pendiente", all: "Todos los clientes", overdue: "Vencidos", today: "Vencen hoy",
  soon: "Próximos 7 días", unscheduled: "Pendientes sin fecha / por revisar", paid: "Sin deuda"
};

export function CreditFilters({ filters }: { filters: AccountFilters }) {
  return (
    <form key={JSON.stringify(filters)} method="get" action="/credits" className="grid min-w-0 items-end gap-3 rounded-xl border bg-card p-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,.8fr)_auto]">
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="credit-q">Buscar cliente</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true"/>
          <Input id="credit-q" name="q" defaultValue={filters.q} placeholder="Nombre, DNI, RUC o teléfono" maxLength={120} className="bg-background pl-9"/>
        </div>
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="credit-state">Estado</Label>
        <Select name="status" defaultValue={filters.status}>
          <SelectTrigger id="credit-state" className="bg-background"><SelectValue/></SelectTrigger>
          <SelectContent>{Object.entries(statusLabels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="credit-frequency">Calendario</Label>
        <Select name="frequency" defaultValue={filters.frequency}>
          <SelectTrigger id="credit-frequency" className="bg-background"><SelectValue/></SelectTrigger>
          <SelectContent><SelectItem value="all">Todos</SelectItem>{frequencies.map(v => <SelectItem key={v} value={v}>{frequencyLabels[v]}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="credit-sort">Ordenar</Label>
        <Select name="sort" defaultValue={filters.sort}>
          <SelectTrigger id="credit-sort" className="bg-background"><SelectValue/></SelectTrigger>
          <SelectContent>
            <SelectItem value="debt">Mayor deuda</SelectItem>
            <SelectItem value="due">Fecha de cobro</SelectItem>
            <SelectItem value="name">Nombre</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit"><Search className="size-4"/>Filtrar</Button>
        <Button variant="outline" asChild><Link href="/credits">Limpiar</Link></Button>
      </div>
    </form>
  );
}
