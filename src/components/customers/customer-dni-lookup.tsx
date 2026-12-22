"use client";

import { useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

export type DniResult = { source: "external"; firstName: string; lastName: string } | { source: "local"; id: string; firstName: string; lastName: string; name: string };

type Props = { value: string; onChange: (value: string) => void; onResult: (result: DniResult) => void; onBusy: (busy: boolean) => void; disabled?: boolean };

export function CustomerDniLookup({ value, onChange, onResult, onBusy, disabled }: Props) {
  const [authorized, setAuthorized] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<{ dni: string; kind: "loading" | "success" | "error"; message: string } | null>(null);
  const current = status?.dni === value && authorized ? status : null;

  useEffect(() => {
    if (!authorized || !/^\d{8}$/.test(value)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      onBusy(true);
      setStatus({ dni: value, kind: "loading", message: "Consultando DNI…" });
      try {
        const response = await fetch("/api/customers/dni", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dni: value, authorized: true }), signal: controller.signal
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.message ?? "No se pudo consultar el DNI.");
        if (controller.signal.aborted) return;
        onResult(body.data as DniResult);
        setStatus({ dni: value, kind: "success", message: body.data.source === "local" ? "Este cliente ya está registrado." : "Datos encontrados. Revísalos antes de guardar." });
      } catch (error) {
        if (!controller.signal.aborted) setStatus({ dni: value, kind: "error", message: error instanceof Error ? error.message : "No se pudo consultar el DNI." });
      } finally {
        if (!controller.signal.aborted) onBusy(false);
      }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [value, authorized, attempt, onResult, onBusy]);

  return (
    <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
      <Label htmlFor="customer-dni">DNI del cliente</Label>
      <div className="flex gap-2">
        <Input id="customer-dni" inputMode="numeric" autoComplete="off" maxLength={8} placeholder="8 dígitos" value={value} disabled={disabled}
          onChange={event => { const next = event.target.value.replace(/\D/g, "").slice(0, 8); if (next === value) return; if (value.length === 8) setAuthorized(false); onBusy(false); setStatus(null); onChange(next); }} />
        <Button type="button" variant="outline" disabled={disabled || !authorized || value.length !== 8 || current?.kind === "loading" || current?.kind === "success"} onClick={() => setAttempt(n => n + 1)}>
          {current?.kind === "loading" ? <Loader2 className="animate-spin" /> : <Search />} Consultar
        </Button>
      </div>
      <label className="flex items-start gap-2 text-xs text-muted-foreground">
        <Checkbox checked={authorized} disabled={disabled} onCheckedChange={checked => { setAuthorized(checked === true); if (checked !== true) { onBusy(false); setStatus(null); } }} />
        <span>El cliente proporcionó su DNI y autorizó la consulta de sus nombres y apellidos en Endpoint.pe para registrarlo.</span>
      </label>
      <p className="text-xs text-muted-foreground">La consulta se realiza automáticamente con los 8 dígitos y la autorización. También puedes ingresar los datos manualmente.</p>
      {current && <p role="status" className={current.kind === "error" ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{current.message}</p>}
    </div>
  );
}
