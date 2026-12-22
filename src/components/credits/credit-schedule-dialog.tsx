"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { frequencies, frequencyLabels, type CollectionFrequency } from "@/modules/credits/collection";

export function CreditScheduleDialog({ customerId, name, frequency }: { customerId: string; name: string; frequency: CollectionFrequency }) {
  const id = useId(), router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(frequency);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  function toggle(next: boolean) {
    if (busy.current) return;
    if (next) setValue(frequency);
    setOpen(next);
  }

  async function save() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const response = await fetch("/api/credits/schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, frequency: value })
      });
      const result = await response.json();
      if (!response.ok || typeof result.data?.assigned !== "number") throw new Error(result.message || "No se pudo guardar el calendario.");
      toast.success("Calendario guardado correctamente.", {
        description: result.data.assigned ? `Se asignó fecha a ${result.data.assigned} fiado(s) pendiente(s).` : frequencyLabels[value]
      });
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el calendario.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline"><CalendarDays className="size-4"/>Calendario</Button>
      </DialogTrigger>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CalendarDays className="size-5 text-muted-foreground"/>Calendario de cobro</DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Label htmlFor={id}>Frecuencia de pago</Label>
          <Select value={value} onValueChange={v => setValue(v as CollectionFrequency)} disabled={pending}>
            <SelectTrigger id={id} className="border-0 bg-muted/40 shadow-sm"><SelectValue/></SelectTrigger>
            <SelectContent>{frequencies.map(f => <SelectItem key={f} value={f}>{frequencyLabels[f]}</SelectItem>)}</SelectContent>
          </Select>
          <p className="rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">Los nuevos fiados tendrán fecha automática. Los pendientes sin fecha recibirán el próximo corte. Las fechas ya acordadas se conservan.</p>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => toggle(false)}>Cancelar</Button>
          <Button type="button" disabled={pending} onClick={() => void save()}>{pending && <Loader2 className="size-4 animate-spin"/>}{pending ? "Guardando…" : "Guardar calendario"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
