"use client";

import { Stepper, StepActions } from "./ui/stepper";
import { startTransition, useActionState, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "./ui/button";
import { createProductAction } from "@/modules/products/actions";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Checkbox } from "./ui/checkbox";


export function ProductForm({ units, categories, brands }: { units: { id: string; name: string; symbol: string; type: string; allowsDecimals: boolean }[]; categories: { id: string; name: string }[]; brands: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createProductAction, null);
  const [categoryId, setCategoryId] = useState(""), [brandId, setBrandId] = useState(""), [unitOfMeasureId, setUnitOfMeasureId] = useState(units[0]?.id ?? ""), [saleType, setSaleType] = useState("QUANTITY"), [allowsDecimals, setAllowsDecimals] = useState(false);
  const [step,setStep]=useState(0),[error,setError]=useState(""),[summary,setSummary]=useState<Record<string,string>>({});
  const formRef=useRef<HTMLFormElement>(null);
  const [values,setValues]=useState<Record<string,string>>({name:"",purchasePrice:"0",salePrice:"",wholesalePrice:"",stock:"0",minimumStock:"0"});
  function advance(){const form=formRef.current;if(!form||step>=2||pending||state?.success)return;const visible=Array.from(form.querySelectorAll<HTMLInputElement>("fieldset:not([hidden]) input"));if(visible.some(input=>!input.reportValidity()))return;if(step===0&&!unitOfMeasureId){setError("Selecciona la unidad de medida.");return;}if(step===1&&!allowsDecimals&&(!Number.isInteger(Number(values.stock))||!Number.isInteger(Number(values.minimumStock)))){setError("El stock debe ser entero si no se permiten cantidades decimales.");return;}setError("");setSummary(Object.fromEntries(Array.from(new FormData(form),([k,v])=>[k,String(v)])));setStep(step+1);}
  function confirm(){
    const form=formRef.current;
    if(!form||step!==2||pending||state?.success||!form.reportValidity())return;
    const data=new FormData(form);
    startTransition(()=>action(data));
  }
  const field = "border-0 bg-muted/40 shadow-sm";

  return <form ref={formRef} onSubmit={event=>event.preventDefault()} className="w-full min-w-0 space-y-5"><Stepper steps={["Datos del producto","Precios e inventario","Confirmación"]} step={step}/>
    <input type="hidden" name="categoryId" value={categoryId} /><input type="hidden" name="brandId" value={brandId} /><input type="hidden" name="unitOfMeasureId" value={unitOfMeasureId} /><input type="hidden" name="saleType" value={saleType} /><input type="hidden" name="allowsDecimals" value={allowsDecimals ? "true" : "false"} /><input type="hidden" name="allowsDiscount" value="true" />

    <fieldset hidden={step!==0} className={step===0?"grid gap-5 sm:grid-cols-2 xl:grid-cols-3":"hidden"}><div className="space-y-2 sm:col-span-2 xl:col-span-3"><Label htmlFor="name">Nombre *</Label><Input id="name" name="name" value={values.name} onChange={e=>setValues(v=>({...v,name:e.target.value}))} minLength={2} maxLength={180} required disabled={pending} placeholder="Nombre del producto" className={field} /></div>

    <p className="text-sm text-muted-foreground sm:col-span-2 xl:col-span-3">El SKU, el QR y el código de barras se generan al guardar.</p>

    <div className="space-y-2"><Label htmlFor="categoryId">Categoría</Label><Select value={categoryId || "none"} onValueChange={v => setCategoryId(v === "none" ? "" : v)} disabled={pending}><SelectTrigger id="categoryId" className={`w-full ${field}`}><SelectValue placeholder="Seleccionar" /></SelectTrigger><SelectContent><SelectItem value="none">Sin categoría</SelectItem>{categories.map(x => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select></div>

    <div className="space-y-2"><Label htmlFor="brandId">Marca</Label><Select value={brandId || "none"} onValueChange={v => setBrandId(v === "none" ? "" : v)} disabled={pending}><SelectTrigger id="brandId" className={`w-full ${field}`}><SelectValue placeholder="Seleccionar" /></SelectTrigger><SelectContent><SelectItem value="none">Sin marca</SelectItem>{brands.map(x => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select></div>

    <div className="space-y-2"><Label htmlFor="unitOfMeasureId">Unidad *</Label><Select value={unitOfMeasureId || undefined} onValueChange={setUnitOfMeasureId} disabled={pending}><SelectTrigger id="unitOfMeasureId" className={`w-full ${field}`}><SelectValue placeholder="Seleccionar" /></SelectTrigger><SelectContent>{units.map(x => <SelectItem key={x.id} value={x.id}>{x.name} ({x.symbol})</SelectItem>)}</SelectContent></Select></div>

    <div className="space-y-2"><Label htmlFor="saleType">Tipo de venta *</Label><Select value={saleType} onValueChange={setSaleType} disabled={pending}><SelectTrigger id="saleType" className={`w-full ${field}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="QUANTITY">Cantidad</SelectItem><SelectItem value="WEIGHT">Peso</SelectItem><SelectItem value="VOLUME">Volumen</SelectItem><SelectItem value="OTHER">Otro</SelectItem></SelectContent></Select></div>

    </fieldset><fieldset hidden={step!==1} className={step===1?"grid gap-5 sm:grid-cols-2 xl:grid-cols-3":"hidden"}>{[["purchasePrice", "Precio de compra *"], ["salePrice", "Precio de venta *"], ["wholesalePrice", "Precio mayorista"], ["stock", "Stock inicial"], ["minimumStock", "Stock mínimo"]].map(([name, label]) => <div key={name} className="space-y-2"><Label htmlFor={name}>{label}</Label><Input id={name} name={name} type="number" min="0" step="0.0001" value={values[name]} onChange={e=>setValues(v=>({...v,[name]:e.target.value}))} required={["salePrice", "purchasePrice"].includes(name)} disabled={pending} className={field} /></div>)}

    <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-muted/40 p-3 sm:col-span-2 xl:col-span-3"><Checkbox id="allowsDecimals" checked={allowsDecimals} onCheckedChange={v => setAllowsDecimals(v === true)} disabled={pending} /><div><p className="text-sm font-medium">Permitir cantidades decimales</p><p className="text-xs text-muted-foreground">Útil para productos vendidos por peso o volumen.</p></div></label>

    </fieldset>{step===2&&<dl className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">{[["Nombre",summary.name],["Categoría",categories.find(x=>x.id===categoryId)?.name??"Sin categoría"],["Marca",brands.find(x=>x.id===brandId)?.name??"Sin marca"],["Unidad",units.find(x=>x.id===unitOfMeasureId)?.name],["Precio de compra",summary.purchasePrice],["Precio de venta",summary.salePrice],["Precio mayorista",summary.wholesalePrice||"—"],["Stock inicial",summary.stock],["Stock mínimo",summary.minimumStock],["Cantidades decimales",allowsDecimals?"Sí":"No"]].map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-sm font-medium">{value}</dd></div>)}</dl>}{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    {state && !state.success && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive sm:col-span-2 xl:col-span-3">{state.message}</p>}
    {state?.success && <p role="status" className="rounded-lg bg-muted px-3 py-2 text-sm text-foreground sm:col-span-2 xl:col-span-3">Producto registrado correctamente.</p>}

    {state?.success ? <div className="flex justify-end border-t pt-4"><Button asChild><Link href="/products">Volver a Productos</Link></Button></div> : <StepActions step={step} steps={3} back={()=>{setStep(s=>s-1);setError("")}} next={advance} pending={pending} finalLabel="Confirmar y guardar producto" onFinish={confirm}/>}
  </form>;
}
