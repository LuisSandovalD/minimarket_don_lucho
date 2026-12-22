"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, CheckCircle2, Loader2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PAYMENT_LABELS, PAYMENT_METHODS } from "@/lib/payment-methods";
import { money } from "@/lib/utils";
import { decimal, frequencies, frequencyLabels, parsePayment, type CollectionFrequency } from "@/modules/credits/collection";

const selectClass = "flex h-10 w-full rounded-md border bg-background px-3 text-sm";
const format = (value: number) => money(decimal(value));

export function CreditPaymentDialog({ customerId, name, balance, cashOpen }: { customerId: string; name: string; balance: number; cashOpen: boolean }) {
  const id = useId(), router = useRouter();
  const [open, setOpen] = useState(false), [amount, setAmount] = useState(""), [method, setMethod] = useState("CASH"), [reason, setReason] = useState("");
  const [pending, setPending] = useState(false), [uncertain, setUncertain] = useState(false), [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{ amount: string; balanceBefore: string; balanceAfter: string } | null>(null);
  const key = useRef<string | null>(null), submitting = useRef(false);
  const parsed = parsePayment(amount);
  const valid = parsed !== null && parsed <= balance && balance > 0;
  const locked = pending || uncertain;
  function toggle(next: boolean) {
    if (submitting.current) return;
    if (!next && uncertain) return; // retry with the original key, rather than creating another payment
    if (next) { setAmount(""); setMethod("CASH"); setReason(""); setError(""); setReceipt(null); setUncertain(false); key.current = null; }
    setOpen(next);
    if (!next && receipt) router.refresh();
  }
  function edit(update: () => void) { if (locked) return; key.current = null; setError(""); update(); }
  async function save() {
    if (!valid || submitting.current || receipt) return;
    submitting.current = true; setPending(true); setError("");
    try {
      key.current ??= crypto.randomUUID();
      const response = await fetch("/api/operations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "credit-payment", key: key.current, customerId, amount: decimal(parsed!), method, reason: reason.trim() || "Abono de crédito" }) });
      const json = await response.json();
      if (!response.ok) {
        if (response.status >= 500) { setUncertain(true); throw new Error("No se pudo confirmar el resultado. Reintenta el mismo abono para evitar duplicados."); }
        setUncertain(false);
        throw new Error(json.message || "No se pudo registrar el abono.");
      }
      if (typeof json.data?.amount !== "string" || typeof json.data?.balanceBefore !== "string" || typeof json.data?.balanceAfter !== "string") {
        setUncertain(true); throw new Error("No se recibió la confirmación completa. Reintenta el mismo abono.");
      }
      setReceipt(json.data); setUncertain(false); key.current = null;
    } catch (err) {
      if (err instanceof TypeError || err instanceof SyntaxError) { setUncertain(true); setError("No se pudo confirmar el resultado. Reintenta sin modificar el pago para evitar duplicados."); }
      else setError(err instanceof Error ? err.message : "No se pudo registrar el abono.");
    } finally { submitting.current = false; setPending(false); }
  }
  return <Dialog open={open} onOpenChange={toggle}>
    <DialogTrigger asChild><Button type="button" size="sm" disabled={!cashOpen || balance <= 0} title={!cashOpen ? "Abre caja antes de registrar abonos" : undefined}><Wallet className="size-4"/>Pagar deuda</Button></DialogTrigger>
    <DialogContent showCloseButton={!locked} onEscapeKeyDown={e=>{if(locked)e.preventDefault();}} onPointerDownOutside={e=>{if(locked)e.preventDefault();}}>
      <DialogHeader><DialogTitle>{receipt ? "Abono registrado" : "Registrar pago de deuda"}</DialogTitle><DialogDescription>{name}</DialogDescription></DialogHeader>
      {receipt ? <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-4"><CheckCircle2 className="size-6 text-emerald-600"/><div><p className="font-medium">{Number(receipt.balanceAfter) === 0 ? "Cuenta cancelada" : "Abono aplicado correctamente"}</p><p className="text-sm text-muted-foreground">El movimiento quedó registrado en caja e historial.</p></div></div>
        <dl className="grid gap-2 rounded-lg border p-4 text-sm">
          <div className="flex justify-between"><dt>Saldo anterior</dt><dd>{money(receipt.balanceBefore)}</dd></div>
          <div className="flex justify-between"><dt>Abono recibido</dt><dd>{money(receipt.amount)}</dd></div>
          <div className="flex justify-between border-t pt-3 text-base font-semibold"><dt>Saldo pendiente</dt><dd>{money(receipt.balanceAfter)}</dd></div>
        </dl>
        <DialogFooter><Button type="button" onClick={()=>toggle(false)}>Cerrar</Button></DialogFooter>
      </div> : <form onSubmit={e=>e.preventDefault()} className="space-y-4">
        <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-4"><div><p className="text-xs text-muted-foreground">Deuda actual</p><p className="text-xl font-semibold tabular-nums">{format(balance)}</p></div><Button type="button" variant="outline" size="sm" disabled={locked || parsePayment(decimal(balance)) === null} onClick={()=>edit(()=>setAmount(decimal(balance)))}>Pagar total</Button></div>
        <div className="space-y-2"><Label htmlFor={id+"-amount"}>Importe del abono (S/)</Label><Input id={id+"-amount"} type="number" min="0.01" max={decimal(balance)} step="0.01" inputMode="decimal" value={amount} disabled={locked} onChange={e=>edit(()=>setAmount(e.target.value))} placeholder="0.00"/></div>
        <div className="space-y-2"><Label htmlFor={id+"-method"}>Método de pago</Label><select id={id+"-method"} className={selectClass} disabled={locked} value={method} onChange={e=>edit(()=>setMethod(e.target.value))}>{PAYMENT_METHODS.filter(m=>m!=="CREDIT").map(m=><option key={m} value={m}>{PAYMENT_LABELS[m]}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor={id+"-reason"}>Referencia u observación (opcional)</Label><Input id={id+"-reason"} value={reason} disabled={locked} maxLength={1000} onChange={e=>edit(()=>setReason(e.target.value))} placeholder="Ej. Pago de quincena"/></div>
        <div className="flex justify-between rounded-lg border p-3 text-sm"><span>Saldo después del abono</span><span className="text-base font-semibold tabular-nums">{valid ? format(balance - parsed!) : "—"}</span></div>
        {amount && !valid && <p role="alert" className="text-sm text-destructive">Ingresa un importe mayor a cero, con hasta dos decimales, que no supere la deuda.</p>}
        {reason.trim().length > 0 && reason.trim().length < 3 && <p className="text-sm text-destructive">La observación debe tener al menos 3 caracteres.</p>}
        {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        <DialogFooter><Button type="button" variant="outline" disabled={locked} onClick={()=>toggle(false)}>Cancelar</Button><Button type="button" disabled={!valid || pending || (reason.trim().length>0 && reason.trim().length<3)} onClick={()=>void save()}>{pending&&<Loader2 className="size-4 animate-spin"/>}{pending?"Registrando…":uncertain?"Reintentar abono":"Confirmar abono"}</Button></DialogFooter>
      </form>}
    </DialogContent>
  </Dialog>;
}

export function CreditScheduleDialog({ customerId, name, frequency }: { customerId: string; name: string; frequency: CollectionFrequency }) {
  const id = useId(), router = useRouter();
  const [open, setOpen] = useState(false), [value, setValue] = useState(frequency), [pending, setPending] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState(false);
  const busy = useRef(false);
  function toggle(next: boolean) {
    if (busy.current) return;
    if (next) { setValue(frequency); setMessage(""); setError(false); }
    setOpen(next);
  }
  async function save() {
    if (busy.current) return;
    busy.current = true; setPending(true); setMessage("");
    try {
      const response = await fetch("/api/credits/schedule", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId, frequency: value }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "No se pudo guardar el calendario.");
      setError(false); setMessage(result.data.assigned ? `Calendario guardado. Se asignó fecha a ${result.data.assigned} fiado(s) pendiente(s).` : "Calendario guardado."); router.refresh();
    } catch (err) { setError(true); setMessage(err instanceof Error ? err.message : "No se pudo guardar."); }
    finally { busy.current=false; setPending(false); }
  }
  return <Dialog open={open} onOpenChange={toggle}>
    <DialogTrigger asChild><Button type="button" size="sm" variant="outline"><CalendarDays className="size-4"/>Calendario</Button></DialogTrigger>
    <DialogContent showCloseButton={!pending}>
      <DialogHeader><DialogTitle>Calendario de cobro</DialogTitle><DialogDescription>{name}</DialogDescription></DialogHeader>
      <div className="space-y-3"><Label htmlFor={id}>Frecuencia de pago</Label><select id={id} className={selectClass} value={value} disabled={pending} onChange={e=>{setValue(e.target.value as CollectionFrequency);setMessage("");}}>{frequencies.map(f=><option key={f} value={f}>{frequencyLabels[f]}</option>)}</select>
        <p className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">Al guardar, los nuevos fiados tendrán fecha automática. Los pendientes sin fecha recibirán el próximo corte. No se cambian las fechas ya acordadas ni se posponen deudas vencidas.</p>
      </div>
      {message&&<p role="status" className={error?"text-sm text-destructive":"text-sm font-medium"}>{message}</p>}
      <DialogFooter><Button type="button" variant="outline" disabled={pending} onClick={()=>toggle(false)}>Cerrar</Button><Button type="button" disabled={pending} onClick={()=>void save()}>{pending&&<Loader2 className="size-4 animate-spin"/>}Guardar calendario</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
