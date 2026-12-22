"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Stepper, StepActions } from "@/components/ui/stepper";
import { ProductPicker, ProductImage, type ProductVisualRow } from "@/components/products/product-visual";
import { PAYMENT_METHODS, PAYMENT_LABELS } from "@/lib/payment-methods";
import { validPositive, saleTotal } from "@/modules/operations/workflow";
import { money } from "@/lib/utils";
import { CustomerPicker, type CustomerOption } from "@/components/customers/customer-picker";
import { CustomerQuickDialog } from "@/components/customers/customer-quick-dialog";

type Party = { id: string; name: string; general?: boolean; dni?: string; ruc?: string };
type Line = { product: ProductVisualRow; quantity: number; price: number; batch: string; expiresAt: string };
type Props = { kind: "sale" | "purchase"; parties: Party[]; canCreateCustomer?: boolean; requireDigitalReference?: boolean };

export function TransactionWizard({ kind, parties, canCreateCustomer, requireDigitalReference }: Props) {
  const purchase = kind === "purchase";
  const steps = [purchase ? "Proveedor" : "Cliente", "Productos", "Pago", "Confirmación"];
  const [step, setStep] = useState(0);
  const [partyId, setPartyId] = useState(parties.find(p => p.general)?.id ?? parties[0]?.id ?? "");
  const [added, setAdded] = useState<Party[]>([]);
  const [customerDialog, setCustomerDialog] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [method, setMethod] = useState("CASH");
  const [reason, setReason] = useState("Compra de mercadería");
  const [reference, setReference] = useState("");
  const [received, setReceived] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const attempt = useRef<{ fingerprint: string; keys: string[] } | null>(null);
  const router = useRouter();
  const available = [...added, ...parties.filter(p => !added.some(a => a.id === p.id))];
  const party = available.find(p => p.id === partyId);
  const asCustomer = (p: Party): CustomerOption => ({ ...p, general: !!p.general });
  const general = parties.find(p => p.general);
  function selectCustomer(p: CustomerOption) { setAdded(a => [p, ...a.filter(v => v.id !== p.id)]); setPartyId(p.id); setError(""); }
  const total = saleTotal(lines.map(l => ({ quantity: l.quantity, unitPrice: l.price })));
  const digital = ["YAPE", "PLIN", "CARD", "TRANSFER"].includes(method);

  function validate(index: number): string {
    if (index === 0 && !party) return purchase ? "Selecciona un proveedor." : "Selecciona un cliente.";
    if (index === 1) {
      if (!lines.length) return "Agrega al menos un producto.";
      if (lines.length > (purchase ? 100 : 500)) return "Reduce la cantidad de productos.";
      for (const line of lines) {
        if (!validPositive(line.quantity, 4) || !validPositive(line.price, purchase ? 2 : 4)) return "Revisa las cantidades y los precios o costos: deben ser mayores a cero.";
        if (line.product.allowsDecimals === false && !Number.isInteger(line.quantity)) return line.product.name + " no admite cantidades decimales.";
        if (purchase && line.product.tracksExpiration && (!line.batch.trim() || !line.expiresAt)) return "Completa lote y vencimiento de " + line.product.name + ".";
      }
      if (total <= 0) return "El total debe ser mayor a cero.";
    }
    if (index === 2) {
      if (purchase && reason.trim().length < 3) return "Ingresa un motivo de al menos 3 caracteres.";
      if (!purchase && method === "CREDIT" && party?.general) return "No se puede fiar al cliente general.";
      if (!purchase && method === "CASH" && received !== "" && (!Number.isFinite(Number(received)) || Number(received) < total)) return "El efectivo recibido debe cubrir el total.";
      if (!purchase && digital && requireDigitalReference && !reference.trim()) return "Ingresa la referencia del pago digital.";
    }
    return "";
  }
  function next() {
    const message = validate(step);
    setError(message);
    if (!message) setStep(s => s + 1);
  }
  function update(id: string, patch: Partial<Line>) {
    setLines(current => current.map(l => l.product.id === id ? { ...l, ...patch } : l));
  }
  function add(product: ProductVisualRow) {
    setLines(current => current.some(l => l.product.id === product.id)
      ? current.map(l => l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l)
      : [...current, { product, quantity: 1, price: purchase ? 0 : Number(product.price), batch: "", expiresAt: "" }]);
  }

  async function submit() {
    if (pending || done || step !== 3) return;
    for (let i = 0; i < 3; i++) {
      const message = validate(i);
      if (message) { setStep(i); setError(message); return; }
    }
    const fingerprint = JSON.stringify({ kind, partyId, lines, method, reason, reference, received });
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, keys: lines.map(() => crypto.randomUUID()) };
    const keys = attempt.current.keys;
    setError(""); setPending(true);
    try {
      const payload = purchase ? { kind: "purchase-batch", items: lines.map((line, index) => ({
        kind: "purchase", key: keys[index], supplierId: partyId, productId: line.product.id, quantity: String(line.quantity), amount: String(line.price), method, reason: reason.trim(), batch: line.batch.trim() || undefined, expiresAt: line.expiresAt || undefined
      })) } : { idempotencyKey: keys[0], customerId: partyId, discount: 0, items: lines.map(line => ({ productId: line.product.id, quantity: line.quantity, unitPrice: line.price, discount: 0 })), payments: [{ method, amount: total, receivedAmount: method === "CASH" ? Number(received || total) : undefined, reference: digital ? reference.trim() || undefined : undefined }] };
      const response = await fetch(purchase ? "/api/operations" : "/api/sales", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "No se pudo registrar.");
      setDone(true);
      toast.success(purchase ? "Compra registrada correctamente." : "Venta " + result.data.code + " registrada.");
      router.push(purchase ? "/purchases" : "/sales"); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo registrar. Reintenta sin modificar la operación."); }
    finally { setPending(false); }
  }

  return <div className="w-full min-w-0 space-y-6">
    <Stepper steps={steps} step={step} />
    {step === 0 && <section className="w-full min-w-0 space-y-5 py-2">
      <div className="space-y-1"><h2 className="text-lg font-semibold">{purchase ? "Selecciona el proveedor" : "Selecciona el cliente"}</h2><p className="text-sm text-muted-foreground">{purchase ? "Indica quién suministra la mercadería." : "Elige un cliente existente o registra uno nuevo."}</p></div>
      <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">{purchase?<div className="min-w-0 space-y-2"><Label htmlFor="party">{purchase ? "Proveedor" : "Cliente"}</Label>
      <Select value={partyId || undefined} onValueChange={setPartyId}><SelectTrigger id="party" className="w-full"><SelectValue placeholder="Seleccionar" /></SelectTrigger><SelectContent>{available.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>:<CustomerPicker value={party?asCustomer(party):undefined} general={general?asCustomer(general):undefined} onSelect={selectCustomer}/>}
      {!purchase && canCreateCustomer && <Button type="button" variant="outline" className="sm:mt-7 sm:h-11" onClick={() => setCustomerDialog(true)}>Registrar cliente</Button>}</div>
      {customerDialog && <CustomerQuickDialog onClose={() => setCustomerDialog(false)} onSelect={p => { selectCustomer(p); setCustomerDialog(false); router.refresh(); }} />}
    </section>}
    {step === 1 && <section className="w-full min-w-0 space-y-4">
      <div className="space-y-1"><h2 className="text-lg font-semibold">Agrega los productos</h2><p className="text-sm text-muted-foreground">Busca los artículos que necesitas y ajusta sus cantidades.</p></div>
      <div className="grid items-start gap-5 lg:grid-cols-2"><div className="min-w-0 space-y-3 rounded-xl border p-4"><h3 className="text-sm font-medium">Buscar producto</h3><ProductPicker onSelect={add} placeholder="Buscar por nombre, SKU o código…" /></div>
      <div className="min-w-0 space-y-3 rounded-xl border p-4"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-medium">Productos seleccionados</h3>{lines.length>0&&<span className="text-xs text-muted-foreground">{lines.length}</span>}</div>{lines.map(line => <div key={line.product.id} className="space-y-3 rounded-lg bg-muted/30 p-3">
        <div className="flex items-center gap-3"><ProductImage src={line.product.imageUrl} alt={line.product.name} className="size-14" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{line.product.name}</p><p className="text-xs text-muted-foreground">{line.product.sku} · Stock {line.product.stock}</p></div><Button type="button" variant="ghost" size="icon" aria-label={"Quitar " + line.product.name} onClick={() => setLines(ls => ls.filter(l => l.product.id !== line.product.id))}><Trash2 /></Button></div>
        <div className="grid gap-3 sm:grid-cols-3"><label className="space-y-1 text-sm">Cantidad<Input type="number" min="0.0001" step="0.0001" value={line.quantity} onChange={e => update(line.product.id, { quantity: Number(e.target.value) })} /></label><label className="space-y-1 text-sm">{purchase ? "Costo unitario" : "Precio unitario"}<Input type="number" min="0.0001" step={purchase ? "0.01" : "0.0001"} value={line.price} onChange={e => update(line.product.id, { price: Number(e.target.value) })} /></label><div className="space-y-1"><p className="text-xs text-muted-foreground">Subtotal</p><p className="font-semibold">{money(saleTotal([{ quantity: line.quantity, unitPrice: line.price }]))}</p></div></div>
        {purchase && <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm">Lote{line.product.tracksExpiration ? " *" : " (opcional)"}<Input maxLength={100} value={line.batch} onChange={e => update(line.product.id, { batch: e.target.value })} /></label><label className="space-y-1 text-sm">Vencimiento{line.product.tracksExpiration ? " *" : " (opcional)"}<Input type="date" value={line.expiresAt} onChange={e => update(line.product.id, { expiresAt: e.target.value })} /></label></div>}
      </div>)}
      {!lines.length && <p className="py-5 text-center text-sm text-muted-foreground">Aún no hay productos seleccionados.</p>}
      </div></div>
    </section>}
    {step === 2 && <section className="w-full min-w-0 space-y-5 py-2">
      <div className="space-y-1"><h2 className="text-lg font-semibold">Método de pago</h2><p className="text-sm text-muted-foreground">Selecciona cómo se realizará el pago.</p></div>
      <div className={purchase || method === "CASH" || digital ? "grid items-start gap-5 sm:grid-cols-2" : "grid gap-5"}><div className="min-w-0 space-y-2"><Label>Método de pago</Label><Select value={method} onValueChange={setMethod}><SelectTrigger aria-label="Método de pago" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{PAYMENT_METHODS.filter(m => !purchase || m !== "CREDIT").map(m => <SelectItem key={m} value={m}>{PAYMENT_LABELS[m]}</SelectItem>)}</SelectContent></Select></div>
      {purchase && <label className="space-y-2 text-sm">Motivo<Input value={reason} maxLength={1000} onChange={e => setReason(e.target.value)} /></label>}
      {!purchase && digital && <label className="space-y-2 text-sm">Referencia {requireDigitalReference ? "*" : "(opcional)"}<Input maxLength={100} value={reference} onChange={e => setReference(e.target.value)} /></label>}
      {!purchase && method === "CASH" && <><label className="space-y-2 text-sm">Efectivo recibido<Input type="number" min={total} step="0.01" placeholder={String(total)} value={received} onChange={e => setReceived(e.target.value)} /></label><p className="rounded-xl border bg-muted/25 p-3 text-sm text-muted-foreground sm:col-span-2">Vuelto: <strong className="text-foreground">{money(Math.max(0, Number(received || total) - total))}</strong></p></>}</div>
    </section>}
    {step === 3 && <section className="space-y-4">
      <h2 className="text-lg font-semibold">Revisa antes de confirmar</h2>
      <dl className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">{purchase ? "Proveedor" : "Cliente"}</dt><dd className="font-medium">{party?.name}</dd></div><div><dt className="text-xs text-muted-foreground">Pago</dt><dd className="font-medium">{PAYMENT_LABELS[method]}</dd></div>{purchase && <div><dt className="text-xs text-muted-foreground">Motivo</dt><dd>{reason}</dd></div>}{!purchase && method === "CASH" && <><div><dt className="text-xs text-muted-foreground">Efectivo recibido</dt><dd>{money(Number(received || total))}</dd></div><div><dt className="text-xs text-muted-foreground">Vuelto</dt><dd>{money(Math.max(0, Number(received || total) - total))}</dd></div></>}{!purchase && digital && reference && <div><dt className="text-xs text-muted-foreground">Referencia</dt><dd>{reference}</dd></div>}</dl>
      <ul className="divide-y rounded-xl border px-4">{lines.map(l => <li key={l.product.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium">{l.product.name}</p><p className="text-xs text-muted-foreground">{l.quantity} × {money(l.price)}{l.batch ? " · Lote " + l.batch : ""}{l.expiresAt ? " · Vence " + l.expiresAt : ""}</p></div><p className="shrink-0 font-medium">{money(saleTotal([{ quantity: l.quantity, unitPrice: l.price }]))}</p></li>)}</ul>
      <p className="text-xs text-muted-foreground">El inventario, la caja y los registros se actualizarán solo después de confirmar.</p>
    </section>}
    {step > 0 && lines.length > 0 && <div className="flex items-center justify-between rounded-xl border bg-muted/25 p-4"><span className="text-sm text-muted-foreground">{step === 1 ? `${lines.length} ${lines.length === 1 ? "producto" : "productos"} · Total` : "Total a pagar"}</span><strong className="text-xl tabular-nums">{money(total)}</strong></div>}
    {error && <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
    <StepActions step={step} steps={steps.length} back={() => { setError(""); setStep(s => s - 1); }} next={next} pending={pending || done} finalLabel={purchase ? "Confirmar compra" : "Confirmar venta"} onFinish={() => void submit()} />
  </div>;
}
