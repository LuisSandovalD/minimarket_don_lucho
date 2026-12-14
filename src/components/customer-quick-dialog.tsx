"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { CustomerDniLookup, type DniResult } from "./customer-dni-lookup";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

type Customer = { id: string; name: string; general: boolean; dni?: string };

export function CustomerQuickDialog({ onClose, onSelect }: { onClose: () => void; onSelect: (customer: Customer) => void }) {
  const [dni, setDni] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [result, setResult] = useState<DniResult | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const apply = useCallback((value: DniResult) => { setResult(value); setFirstName(value.firstName); setLastName(value.lastName); }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || lookupBusy) return;
    if (result?.source === "local") {
      onSelect({ id: result.id, name: result.name || "Cliente", general: false, dni });
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/catalog/customers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: { dni, firstName, lastName } }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message ?? "No se pudo registrar el cliente.");
      toast.success("Cliente registrado.");
      onSelect({ id: body.data.id, name: [firstName, lastName].filter(Boolean).join(" ").trim(), general: false, dni });
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo registrar el cliente."); }
    finally { setSaving(false); }
  }

  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader><DialogTitle>Registrar cliente</DialogTitle><DialogDescription>Consulta el DNI o escribe los datos del cliente.</DialogDescription></DialogHeader>
      <form onSubmit={save} className="space-y-4">
        <CustomerDniLookup value={dni} disabled={saving} onBusy={setLookupBusy} onResult={apply} onChange={value => { setDni(value); if (result) { setFirstName(""); setLastName(""); } setResult(null); }} />
        <div className="space-y-2"><Label htmlFor="quick-firstName">Nombres</Label><Input id="quick-firstName" value={firstName} onChange={e=>setFirstName(e.target.value)} required={result?.source!=="local"} disabled={saving||lookupBusy||result?.source==="local"} /></div>
        <div className="space-y-2"><Label htmlFor="quick-lastName">Apellidos</Label><Input id="quick-lastName" value={lastName} onChange={e=>setLastName(e.target.value)} disabled={saving||lookupBusy||result?.source==="local"} /></div>
        <Button className="w-full" disabled={saving||lookupBusy||!!dni&&dni.length!==8}>{result?.source==="local"?"Usar cliente existente":saving?"Guardando…":"Registrar y seleccionar"}</Button>
      </form>
    </DialogContent>
  </Dialog>;
}
