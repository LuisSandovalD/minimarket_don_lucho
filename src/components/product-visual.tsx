"use client";

import Image from "next/image";
import { ImageIcon, Search, Check, X, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { money } from "@/lib/utils";

export type ProductVisualRow = {
  id: string;
  sku: string;
  name: string;
  price: string;
  stock: string;
  unit: string;
  allowsDecimals?: boolean;
  tracksExpiration?: boolean;
  imageUrl?: string | null;
  code?: string | null;
};

export function ProductImage({ src, alt, className }: { src?: string | null; alt: string; className?: string }) {
  return (
    <div className={cn("relative shrink-0 overflow-hidden rounded-2xl bg-muted/50 shadow-sm", className)}>
      {src ? (
        <Image src={src} alt={alt} fill unoptimized sizes="160px" className="object-contain p-2" />
      ) : (
        <div className="flex h-full w-full items-center justify-center"><ImageIcon className="size-6 text-muted-foreground/40" /></div>
      )}
    </div>
  );
}

export function ProductPicker({ value, onSelect, disabled, placeholder = "Seleccionar producto" }: { value?: string; onSelect: (product: ProductVisualRow) => void; disabled?: boolean; placeholder?: string }) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ query: string; rows: ProductVisualRow[]; error?: boolean } | null>(null);
  const [retry, setRetry] = useState(0);
  const term = query.trim();
  const current = result?.query === term ? result : null;
  const rows = current?.rows ?? [];

  useEffect(() => {
    if (!term || disabled) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/products/search?q=${encodeURIComponent(term)}&limit=30&smart=1`, { signal: controller.signal });
        if (!r.ok) throw new Error("search");
        const data = await r.json();
        if (!controller.signal.aborted) setResult({ query: term, rows: data.data ?? [] });
      } catch {
        if (!controller.signal.aborted) setResult({ query: term, rows: [], error: true });
      }
    }, 220);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [term, disabled, retry]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label="Buscar productos" value={query} onChange={e => { if (e.target.value.trim() !== term) setResult(null); setQuery(e.target.value); }} disabled={disabled} maxLength={120} placeholder={placeholder} className="h-11 bg-muted/30 pr-10 pl-9" />
        {query && <button type="button" aria-label="Limpiar búsqueda" disabled={disabled} onClick={() => { setQuery(""); setResult(null); }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:bg-accent"><X className="size-4" /></button>}
      </div>
      {!term ? <p className="text-xs text-muted-foreground">Escribe un nombre, SKU o código de barras para buscar.</p> :
        <div className="overflow-hidden rounded-xl border bg-card">
          <div role="status" className="border-b px-3 py-2 text-xs text-muted-foreground">{!current ? "Buscando productos…" : current.error ? "No se pudo completar la búsqueda." : rows.length ? `${rows.length} ${rows.length === 1 ? "resultado" : "resultados"}${rows.length === 30 ? " · Afina la búsqueda para ver otros productos" : ""}` : "Sin coincidencias"}</div>
          {current?.error ? <button type="button" className="m-3 text-sm underline" onClick={() => { setResult(null); setRetry(n => n + 1); }}>Reintentar</button> : current && !rows.length ? <p className="p-4 text-sm text-muted-foreground">Prueba otro nombre o código.</p> :
            <div className="max-h-72 divide-y overflow-y-auto">{rows.map(product => (
              <button type="button" key={product.id} onClick={() => onSelect(product)} disabled={disabled} className={cn("flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-accent", value === product.id && "bg-muted")}>
                <ProductImage src={product.imageUrl} alt={product.name} className="size-10 rounded-lg" />
                <div className="min-w-0 flex-1"><p className="text-sm font-medium">{product.name}</p><p className="text-xs text-muted-foreground">{product.sku}{product.code && product.code !== product.sku ? ` · ${product.code}` : ""} · Stock ${product.stock} ${product.unit}</p></div>
                <span className="shrink-0 text-sm font-medium tabular-nums">{money(product.price)}</span>
                {value === product.id ? <Check className="size-4 shrink-0" /> : <Plus className="size-4 shrink-0 text-muted-foreground" />}
              </button>
            ))}</div>}
        </div>}
    </div>
  );
}
