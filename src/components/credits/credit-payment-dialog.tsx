"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PAYMENT_LABELS, PAYMENT_METHODS } from "@/lib/payment-methods";
import { money } from "@/lib/utils";
import { decimal, parsePayment } from "@/modules/credits/collection";

const field = "border-0 bg-muted/40 shadow-sm";
const format = (value: number) => money(decimal(value));

export function CreditPaymentDialog({ customerId, name, balance, cashOpen }: { customerId: string; name: string; balance: number; cashOpen: boolean }) {
  const id = useId(), router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const key = useRef<string | null>(null);
  const submitting = useRef(false);
  const parsed = parsePayment(amount);
  const valid = parsed !== null && parsed <= balance && balance > 0;
  const validReason = !reason.trim() || reason.trim().length >= 3;
  const locked = pending || uncertain;

  function toggle(next: boolean) {
    if (submitting.current || (!next && uncertain)) return;
    if (next) {
      setAmount(""); setMethod("CASH"); setReason(""); setError(""); setUncertain(false);
      key.current = null;
    }
    setOpen(next);
  }

  function edit(update: () => void) {
    if (locked) return;
    key.current = null;
    setError("");
    update();
  }

  async function save() {
    if (!valid || !validReason || submitting.current || !cashOpen) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      key.current ??= crypto.randomUUID();
      const response = await fetch("/api/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "credit-payment", key: key.current, customerId, amount: decimal(parsed!), method, reason: reason.trim() || "Abono de crédito" })
      });
      const json = await response.json();
      if (!response.ok) {
        if (response.status >= 500) {
          setUncertain(true);
          throw new Error("No se pudo confirmar el resultado. Reintenta el mismo abono para evitar duplicados.");
        }
        setUncertain(false);
        throw new Error(json.message || "No se pudo registrar el abono.");
      }
      if (typeof json.data?.amount !== "string" || typeof json.data?.balanceBefore !== "string" || typeof json.data?.balanceAfter !== "string") {
        setUncertain(true);
        throw new Error("No se recibió la confirmación completa. Reintenta el mismo abono.");
      }
      toast.success("Abono registrado correctamente.", {
        description: `${name} · Abono: ${money(json.data.amount)} · Saldo pendiente: ${money(json.data.balanceAfter)}`
      });
      key.current = null;
      setUncertain(false);
      setOpen(false);
      router.refresh();
    } catch (err) {
      const message = err instanceof TypeError || err instanceof SyntaxError
        ? "No se pudo confirmar el resultado. Reintenta sin modificar el pago para evitar duplicados."
        : err instanceof Error ? err.message : "No se pudo registrar el abono.";
      if (err instanceof TypeError || err instanceof SyntaxError) setUncertain(true);
      setError(message);
      toast.error(message);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" disabled={!cashOpen || balance <= 0} title={!cashOpen ? "Abre caja antes de registrar abonos" : undefined}>
          <Wallet className="size-4"/>Pagar deuda
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={!locked} onEscapeKeyDown={e => { if (locked) e.preventDefault(); }} onPointerDownOutside={e => { if (locked) e.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Wallet className="size-5 text-muted-foreground"/>Registrar pago de deuda</DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>
        <form onSubmit={e => e.preventDefault()} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/40 p-4">
            <div><p className="text-xs text-muted-foreground">Deuda actual</p><p className="text-2xl font-semibold tracking-tight tabular-nums">{format(balance)}</p></div>
            <Button type="button" variant="outline" size="sm" disabled={locked || parsePayment(decimal(balance)) === null} onClick={() => edit(() => setAmount(decimal(balance)))}>Pagar total</Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={id+"-amount"}>Importe del abono (S/)</Label>
              <Input id={id+"-amount"} type="number" min="0.01" max={decimal(balance)} step="0.01" inputMode="decimal" value={amount} disabled={locked} onChange={e => edit(() => setAmount(e.target.value))} placeholder="0.00" className={field}/>
            </div>
            <div className="space-y-2">
              <Label htmlFor={id+"-method"}>Método de pago</Label>
              <Select value={method} onValueChange={v => edit(() => setMethod(v))} disabled={locked}>
                <SelectTrigger id={id+"-method"} className={field}><SelectValue/></SelectTrigger>
                <SelectContent>{PAYMENT_METHODS.filter(m => m !== "CREDIT").map(m => <SelectItem key={m} value={m}>{PAYMENT_LABELS[m]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor={id+"-reason"}>Referencia u observación (opcional)</Label>
              <Input id={id+"-reason"} value={reason} disabled={locked} maxLength={1000} onChange={e => edit(() => setReason(e.target.value))} placeholder="Ej. Pago de quincena" className={field}/>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-4 text-sm">
            <span>Saldo después del abono</span><span className="text-lg font-semibold tabular-nums">{valid ? format(balance - parsed!) : "—"}</span>
          </div>
          {!!amount && !valid && <p role="alert" className="text-sm text-destructive">Ingresa un importe mayor a cero, con hasta dos decimales, que no supere la deuda.</p>}
          {!validReason && <p className="text-sm text-destructive">La observación debe tener al menos 3 caracteres.</p>}
          {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={locked} onClick={() => toggle(false)}>Cancelar</Button>
            <Button type="button" disabled={!valid || !validReason || pending || !cashOpen} onClick={() => void save()}>
              {pending && <Loader2 className="size-4 animate-spin"/>}{pending ? "Registrando…" : uncertain ? "Reintentar abono" : "Confirmar abono"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
