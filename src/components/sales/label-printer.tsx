"use client";

import { labelGrid } from "@/components/panel/layout-classes";
import { Skeleton } from "@/components/ui/skeleton";


import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, ChevronLeft, ChevronRight, FileDown, Search } from "lucide-react";
import { toast } from "sonner";
import { money } from "@/lib/utils";
import {
  LABEL_PDF_FILENAME, MAX_LABEL_COPIES, MAX_LABEL_PRODUCTS, MAX_LABELS_PER_PDF,
  type LabelRequest
} from "@/modules/products/labels";
import { CameraScanner } from "@/components/products/camera-scanner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

type ProductRow = { id: string; sku: string; name: string; price: string };
type SelectedRow = { product: ProductRow; copies: number };
type CatalogPage = { data: ProductRow[]; page: number; totalPages: number; total: number };
const PAGE_SIZE = 10;
const formatCount = new Intl.NumberFormat("es-PE");

export function LabelPrinter() {
  const [search, setSearch] = useState("");
  const [catalog, setCatalog] = useState({ q: "", page: 1 });
  const [selected, setSelected] = useState<Record<string, SelectedRow>>({});
  const [showSelected, setShowSelected] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [mode, setMode] = useState<LabelRequest["mode"]>("both");
  const [perPage, setPerPage] = useState<LabelRequest["perPage"]>(24);
  const [printing, setPrinting] = useState(false);
  const [selectingAll, setSelectingAll] = useState(false);

  const query = search.trim();
  useEffect(() => {
    if (query === catalog.q) return;
    const timer = setTimeout(() => setCatalog({ q: query, page: 1 }), 220);
    return () => clearTimeout(timer);
  }, [query, catalog.q]);

  const page = useQuery<CatalogPage>({
    queryKey: ["label-products", catalog.q, catalog.page],
    placeholderData: (previous, previousQuery) => previousQuery?.queryKey[1] === catalog.q ? previous : undefined,
    queryFn: async ({ signal }): Promise<CatalogPage> => {
      const params = new URLSearchParams({ q: catalog.q, page: String(catalog.page), limit: String(PAGE_SIZE) });
      const response = await fetch(`/api/products/search?${params}`, { signal });
      if (!response.ok) throw new Error("No se pudieron cargar los productos.");
      return response.json();
    }
  });

  const selection = Object.values(selected);
  const count = selection.length;
  const copies = selection.reduce((total, item) => total + item.copies, 0);
  const loading = query !== catalog.q || page.isPending;
  const catalogRows = loading ? [] : page.data?.data ?? [];
  const rows = showSelected ? selection.map(item => item.product) : catalogRows;
  const allOnPage = catalogRows.length > 0 && catalogRows.every(product => selected[product.id]);
  const overLimit = count > MAX_LABEL_PRODUCTS || copies > MAX_LABELS_PER_PDF;

  function toggle(product: ProductRow) {
    setSelected(current => {
      const next = { ...current };
      if (next[product.id]) delete next[product.id];
      else next[product.id] = { product, copies: 1 };
      return next;
    });
  }

  function togglePage() {
    setSelected(current => {
      const next = { ...current };
      for (const product of catalogRows) {
        if (allOnPage) delete next[product.id];
        else next[product.id] ??= { product, copies: 1 };
      }
      return next;
    });
  }

  async function selectAllPages() {
    if (selectingAll || loading || page.isPlaceholderData || !page.data?.total) return;
    setSelectingAll(true);
    try {
      const params = new URLSearchParams({ q: catalog.q, all: "1" });
      const response = await fetch(`/api/products/search?${params}`);
      if (!response.ok) throw new Error("No se pudieron seleccionar todos los productos.");
      const { data }: { data: ProductRow[] } = await response.json();
      setSelected(current => {
        const next = { ...current };
        for (const product of data) next[product.id] ??= { product, copies: 1 };
        return next;
      });
      toast.success(`${formatCount.format(data.length)} productos del catálogo incluidos en la selección.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron seleccionar todos los productos.");
    } finally {
      setSelectingAll(false);
    }
  }

  async function selectCode(raw: string) {
    const code = raw.trim();
    if (!code || scanning || selectingAll) return;
    setScanning(true);
    try {
      const params = new URLSearchParams({ q: code, exact: "1" });
      const response = await fetch(`/api/products/search?${params}`);
      if (!response.ok) throw new Error("No se pudo buscar el código.");
      const { data }: { data: ProductRow[] } = await response.json();
      if (data.length !== 1) throw new Error(data.length
        ? "El código identifica a más de un producto. Usa su SKU o selecciónalo en el catálogo."
        : "No se encontró un producto con ese código.");
      const product = data[0];
      setSelected(current => ({
        ...current,
        [product.id]: { product, copies: Math.min(MAX_LABEL_COPIES, (current[product.id]?.copies ?? 0) + 1) }
      }));
      setManualCode("");
      toast.success(`${product.name} agregado a la selección`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo agregar el producto.");
    } finally {
      setScanning(false);
    }
  }

  async function downloadPdf() {
    if (!count || overLimit || printing || selectingAll) return;
    setPrinting(true);
    try {
      const products = selection.map(item => ({ id: item.product.id, copies: item.copies }));
      const response = await fetch("/api/products/labels", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, perPage, products } satisfies LabelRequest)
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.message ?? "No se pudo generar el PDF.");
      }
      const url = URL.createObjectURL(await response.blob());
      const download = document.createElement("a");
      download.href = url;
      download.download = LABEL_PDF_FILENAME;
      document.body.append(download);
      download.click();
      download.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo generar el PDF.");
    } finally {
      setPrinting(false);
    }
  }

  return (
    <div className={labelGrid}>
      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="px-5 pt-5 pb-4 sm:px-6 sm:pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Productos</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant={showSelected ? "secondary" : "outline"} size="sm"
                disabled={selectingAll} aria-pressed={showSelected} onClick={() => setShowSelected(value => !value)}>Ver selección</Button>
              <Dialog>
                <DialogTrigger asChild>
                  <Button type="button" variant="outline" size="sm" disabled={selectingAll}><Camera aria-hidden="true" /> Escanear</Button>
                </DialogTrigger>
                <DialogContent showCloseButton={false} className="max-h-[85dvh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Escanear producto</DialogTitle>
                    <DialogDescription>Usa la cámara o introduce un código con el lector o el teclado.</DialogDescription>
                  </DialogHeader>
                  <form className="flex gap-2" onSubmit={event => { event.preventDefault(); void selectCode(manualCode); }}>
                    <Input aria-label="Código del producto" value={manualCode} onChange={event => setManualCode(event.target.value)} placeholder="SKU o código de barras" />
                    <Button type="submit" disabled={!manualCode.trim() || scanning || selectingAll}>Agregar</Button>
                  </form>
                  <CameraScanner onScan={code => { void selectCode(code); }} />
                  <DialogClose asChild><Button type="button" variant="ghost" className="justify-self-end">Cerrar</Button></DialogClose>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 px-5 pb-5 sm:px-6 sm:pb-6">
          {showSelected ? (
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-medium">Productos seleccionados</h2>
              {count > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => setSelected({})}>Limpiar selección</Button>}
            </div>
          ) : (
            <>
              <div className="relative">
                <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" disabled={selectingAll} value={search} onChange={event => setSearch(event.target.value)} aria-label="Buscar productos"
                  placeholder="Buscar por nombre, SKU o código" className="h-10 pl-9" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground" role="status">
                  {loading ? "Cargando productos…" : page.data ? `${formatCount.format(page.data.total)} ${page.data.total === 1 ? "producto" : "productos"}` : null}
                </p>
                {loading && !catalogRows.length && <div className="flex flex-wrap items-center gap-2"><Skeleton className="h-8 w-36"/><Skeleton className="h-8 w-48 max-w-full"/></div>}
                {catalogRows.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={page.isPlaceholderData || selectingAll} onClick={togglePage}>
                      {allOnPage ? "Quitar selección de esta página" : "Seleccionar esta página"}
                    </Button>
                    <Button type="button" variant="secondary" size="sm" disabled={page.isPlaceholderData || selectingAll || scanning || printing} onClick={() => void selectAllPages()}>
                      {selectingAll ? "Seleccionando productos…" : "Seleccionar todo de todas las páginas"}
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}

          {rows.length > 0 ? (
            <ul className="divide-y divide-border rounded-xl border">
              {rows.map(product => {
                const current = selected[product.id];
                const checkboxId = `label-product-${product.id}`;
                return (
                  <li key={product.id} className="flex min-w-0 items-center gap-3 px-3 py-3 hover:bg-muted/45 sm:px-4">
                    <Checkbox id={checkboxId} checked={!!current} disabled={selectingAll || (!showSelected && page.isPlaceholderData)} onCheckedChange={() => toggle(product)} />
                    <label htmlFor={checkboxId} className="min-w-0 flex-1 cursor-pointer space-y-1">
                      <span className="block text-sm leading-snug font-medium wrap-anywhere">{product.name}</span>
                      <span className="block text-xs text-muted-foreground">{product.sku} · {money(product.price)}</span>
                    </label>
                    {current && <Input type="number" min={1} max={MAX_LABEL_COPIES}
                      aria-label={`Copias de ${product.name}`} disabled={selectingAll} value={current.copies}
                      className="w-16 shrink-0 px-2 text-center tabular-nums sm:w-20"
                      onChange={event => {
                        const next = Math.min(MAX_LABEL_COPIES, Math.max(1, Math.trunc(Number(event.target.value)) || 1));
                        setSelected(items => ({ ...items, [product.id]: { product, copies: next } }));
                      }} />}
                  </li>
                );
              })}
            </ul>
          ) : loading && !showSelected ? (
            <ul aria-busy="true" aria-label="Cargando productos" className="divide-y divide-border rounded-xl border">
              {Array.from({length:PAGE_SIZE},(_,i)=><li key={i} className="flex items-center gap-3 px-3 py-3 sm:px-4"><Skeleton className="size-4 shrink-0"/><div className="min-w-0 flex-1 space-y-1"><Skeleton className="h-5 w-56 max-w-full"/><Skeleton className="h-4 w-24"/></div></li>)}
            </ul>
          ) : showSelected || (!loading && !page.isError) ? (
            <p className="rounded-xl border px-4 py-8 text-center text-sm text-muted-foreground">
              {showSelected ? "Selecciona productos en el catálogo para ajustar sus copias aquí." : "No se encontraron productos."}
            </p>
          ) : !loading && page.isError ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
              No se pudieron cargar los productos.
              <Button type="button" variant="outline" size="sm" onClick={() => void page.refetch()}>Reintentar</Button>
            </div>
          ) : null}

          {!showSelected && !loading && page.data && page.data.totalPages > 1 && (
            <nav aria-label="Páginas del catálogo" className="flex flex-wrap items-center justify-between gap-2">
              <Button type="button" variant="outline" size="sm" disabled={selectingAll || page.isPlaceholderData || page.data.page <= 1}
                onClick={() => setCatalog({ q: catalog.q, page: (page.data?.page ?? 1) - 1 })}><ChevronLeft aria-hidden="true" /> Anterior</Button>
              <span className="text-sm text-muted-foreground tabular-nums">Página {page.data.page} de {page.data.totalPages}</span>
              <Button type="button" variant="outline" size="sm" disabled={selectingAll || page.isPlaceholderData || page.data.page >= page.data.totalPages}
                onClick={() => setCatalog({ q: catalog.q, page: (page.data?.page ?? 1) + 1 })}>Siguiente <ChevronRight aria-hidden="true" /></Button>
            </nav>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl shadow-sm xl:sticky xl:top-20">
        <CardHeader className="px-5 pt-5 pb-4 sm:px-6 sm:pt-6"><CardTitle>Impresión</CardTitle></CardHeader>
        <CardContent className="space-y-5 px-5 pb-5 sm:px-6 sm:pb-6">
          <div className="space-y-2">
            <Label htmlFor="label-mode">Tipo de código</Label>
            <Select value={mode} onValueChange={value => setMode(value as LabelRequest["mode"])}>
              <SelectTrigger id="label-mode"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="both">QR + código de barras</SelectItem>
                <SelectItem value="qr">Solo QR</SelectItem>
                <SelectItem value="barcode">Solo código de barras</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="label-layout">Etiquetas por página</Label>
            <Select value={String(perPage)} onValueChange={value => setPerPage(Number(value) as LabelRequest["perPage"])}>
              <SelectTrigger id="label-layout"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="12">12 grandes · 3 × 4</SelectItem>
                <SelectItem value="24">24 medianas · 4 × 6</SelectItem>
                <SelectItem value="40">40 pequeñas · 5 × 8</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Separator />
          <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
            {formatCount.format(count)} {count === 1 ? "producto" : "productos"} · {formatCount.format(copies)} {copies === 1 ? "etiqueta" : "etiquetas"}
          </p>
          {overLimit && <p className="text-sm text-muted-foreground" role="alert">
            Divide la selección en tandas de hasta {formatCount.format(MAX_LABEL_PRODUCTS)} productos y {formatCount.format(MAX_LABELS_PER_PDF)} etiquetas.
          </p>}
          <Button type="button" className="w-full" disabled={!count || overLimit || printing || selectingAll} onClick={() => void downloadPdf()}>
            <FileDown aria-hidden="true" /> {printing ? "Generando PDF…" : "Descargar PDF"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
