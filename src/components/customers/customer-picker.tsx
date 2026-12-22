"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSearchIndex } from "@/components/providers/search-index-provider";
import { rankCustomers } from "@/modules/search/customer-rank";

export type CustomerOption = { id: string; name: string; general: boolean; dni?: string; ruc?: string };
type Props = { value?: CustomerOption; general?: CustomerOption; onSelect: (customer: CustomerOption) => void; id?: string };
type SearchResult = { term: string; rows: CustomerOption[]; more?: boolean; error?: boolean };

export function CustomerPicker({ value, general, onSelect, id }: Props) {
  const uid = useId();
  const inputId = id ?? uid;
  const listId = uid + "-results";
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [index, setIndex] = useState(0);
  const [retry, setRetry] = useState(0);
  const term = query.trim();
  const {customers}=useSearchIndex();
  const complete=customers?.complete===true;
  const local=useMemo(()=>{const candidates=[value,general,...(customers?.rows??[])].filter((c):c is CustomerOption=>!!c);return rankCustomers(term,[...new Map(candidates.reverse().map(c=>[c.id,c])).values()]);},[term,value,general,customers]);
  const needsRemote=!complete||local.length===0;
  const current = result?.term === term ? result : null;
  const rows = !term?[]:!needsRemote?local:current&&!current.error?current.rows:local;
  const loading=!!(term&&needsRemote&&!current);
  const error=!!(needsRemote&&current?.error);

  useEffect(() => {
    if (!open || !term || !needsRemote) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/customers/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: term }), signal: controller.signal });
        if (!response.ok) throw new Error("search");
        const body = await response.json();
        if (!controller.signal.aborted) setResult({ term, rows: body.data, more: body.more });
      } catch {
        if (!controller.signal.aborted) setResult({ term, rows: [], error: true });
      }
    }, 80);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [open, term, retry, needsRemote]);

  function close() { setOpen(false); setQuery(""); setResult(null); setIndex(0); }
  function choose(customer: CustomerOption) { onSelect(customer); close(); }
  function show() { if (!open) { setOpen(true); setQuery(""); setIndex(0); } }

  return <div className="w-full min-w-0 space-y-2" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}>
    <Label htmlFor={inputId}>Cliente</Label>
    <div className="relative">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/>
      <Input ref={input} id={inputId} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open ? listId : undefined} aria-activedescendant={open && rows[index] ? listId + "-" + index : undefined}
        autoComplete="off" maxLength={120} placeholder="Buscar por nombres, apellidos, DNI o RUC…" value={open ? query : value?.name ?? ""} onFocus={show} onClick={show}
        onChange={event => { const next = event.target.value; if (next.trim() !== term) setResult(null); setQuery(next); setOpen(true); setIndex(0); }}
        onKeyDown={event => {
          if (event.key === "Escape" && open) { event.preventDefault(); close(); }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); if (!open) show(); else setIndex(i => Math.max(0, Math.min(rows.length - 1, i + (event.key === "ArrowDown" ? 1 : -1)))); }
          if (event.key === "Enter" && open) { event.preventDefault(); if (rows[index]) choose(rows[index]); }
        }} className="h-11 w-full bg-muted/30 pl-9 pr-10"/>
      <button type="button" aria-label={open?"Cerrar búsqueda":"Abrir búsqueda de clientes"} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:bg-accent" onMouseDown={event=>event.preventDefault()} onClick={()=>{if(open)close();else{input.current?.focus();show();}}}><ChevronDown className="size-4"/></button>
    </div>
    {open && <div className="overflow-hidden rounded-xl border bg-popover">
      <div role="status" className="border-b px-3 py-2 text-xs text-muted-foreground">{!term?"Escribe el nombre o documento para buscar.":loading&&!rows.length?"Buscando clientes…":error&&!rows.length?"No se pudo completar la búsqueda.":rows.length?`${rows.length} coincidencias${rows.length===30||current?.more?" · Afina la búsqueda":""}`:"No se encontraron clientes."}</div>
      <div id={listId} role="listbox" aria-label="Resultados de clientes" className="max-h-64 divide-y overflow-y-auto overscroll-contain">
        {rows.map((customer,i)=><div key={customer.id} id={listId+"-"+i} role="option" aria-selected={value?.id===customer.id} onMouseDown={event=>event.preventDefault()} onClick={()=>choose(customer)} onMouseMove={()=>setIndex(i)} className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm ${index===i?"bg-accent":"hover:bg-accent"}`}>
          <div className="min-w-0 flex-1"><p className="break-words font-medium">{customer.name}</p>{(customer.dni||customer.ruc)&&<p className="text-xs text-muted-foreground">{[customer.dni?"DNI "+customer.dni:"",customer.ruc?"RUC "+customer.ruc:""].filter(Boolean).join(" · ")}</p>}</div>{value?.id===customer.id&&<Check className="size-4 shrink-0"/>}
        </div>)}
      </div>
      {error&&<button type="button" className="px-3 py-2 text-sm underline" onClick={()=>{setResult(null);setRetry(n=>n+1);}}>Reintentar</button>}
    </div>}
    {value && <p className="text-xs text-muted-foreground">Cliente seleccionado: {value.name}{value.dni?" · DNI "+value.dni:""}</p>}
  </div>;
}
