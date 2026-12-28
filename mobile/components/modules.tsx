import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Banknote, Boxes, ChartNoAxesCombined, CircleDollarSign, ClipboardList, CloudOff, FileSpreadsheet, History, Package, PackageX, ReceiptText, RefreshCw, ScanBarcode, Settings, ShieldCheck, ShoppingCart, Users, WalletCards, Wrench } from "lucide-react";
import { toast } from "sonner";
import { ModuleHeader } from "@/components/panel/module-header";
import { ModuleActions } from "@/components/panel/module-actions";
import { DashboardMetrics } from "@/components/dashboard/dashboard-metrics";
import { SearchIndexProvider } from "@/components/providers/search-index-provider";
import { Pos } from "@/components/sales/pos";
import { ProductImage } from "@/components/products/product-visual";
import { OperationForm } from "@/components/operations/operation-form";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { money, dateTime } from "@/lib/utils";
import { productGrid } from "@/components/panel/layout-classes";
import { bootstrap, pairDevice, syncNow } from "../platform/api";
import { deviceStore, getRows, pendingOperations, serverStore, syncStore } from "../platform/store";
import type { MobileUser, StoredRow, SyncState } from "../types";

function nameOf(row: StoredRow) {
  return String(row.legalName || `${row.firstName ?? ""} ${row.lastName ?? ""}`.trim() || row.name || "—");
}

function useRows<T extends StoredRow>(table: string) {
  const [rows, setRows] = useState<T[]>([]);
  useEffect(() => {
    const load = () => void getRows<T>(table).then(setRows);
    load();
    window.addEventListener("mdl:data", load);
    return () => window.removeEventListener("mdl:data", load);
  }, [table]);
  return rows;
}

export function MobileSyncBar() {
  const [state, setState] = useState<SyncState>({ cursor: "0", pending: 0 });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const load = () => void Promise.all([syncStore.get(), pendingOperations()]).then(([current, pending]) => setState({ ...current, pending: pending.length }));
    load(); window.addEventListener("mdl:data", load); return () => window.removeEventListener("mdl:data", load);
  }, []);
  async function synchronize() {
    setBusy(true);
    try { await syncNow(); toast.success("Datos sincronizados con el servidor."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo sincronizar."); }
    finally { setBusy(false); setState(await syncStore.get()); }
  }
  return <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2 text-xs text-muted-foreground">
    <span className="flex items-center gap-2">{navigator.onLine ? <RefreshCw className="size-3.5" /> : <CloudOff className="size-3.5" />}{state.pending ? `${state.pending} operación(es) pendiente(s)` : state.lastSyncAt ? `Actualizado ${dateTime(state.lastSyncAt)}` : "Datos locales disponibles"}</span>
    <Button size="sm" variant="ghost" disabled={busy} onClick={() => void synchronize()}><RefreshCw className={`size-3.5 ${busy ? "animate-spin" : ""}`} />Sincronizar</Button>
  </div>;
}

export function MobileDashboard({ user }: { user: MobileUser }) {
  const sales = useRows("sales"), expenses = useRows("expenses"), products = useRows("products"), credits = useRows("credits");
  const validSales = sales.filter(row => !["CANCELLED", "REFUNDED"].includes(String(row.status)));
  const salesTotal = validSales.reduce((sum, row) => sum + Number(row.total || 0), 0);
  const expenseTotal = expenses.filter(row => row.status === "ACTIVE").reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const low = products.filter(row => Number(row.stock) <= Number(row.minimumStock)).length;
  const empty = products.filter(row => Number(row.stock) <= 0).length;
  const debt = credits.reduce((sum, row) => sum + Number(row.balance || 0), 0);
  const metrics = [
    { label: "Ventas sincronizadas", value: money(salesTotal), icon: CircleDollarSign, caption: `${validSales.length} operaciones disponibles en el teléfono`, primary: true },
    { label: "Gastos sincronizados", value: money(expenseTotal), icon: Banknote, caption: "Registros activos en SQLite" },
    { label: "Stock bajo", value: low.toLocaleString("es-PE"), icon: Boxes, caption: "En su mínimo o por debajo" },
    { label: "Sin existencias", value: empty.toLocaleString("es-PE"), icon: PackageX, caption: "Stock en cero o negativo" },
    { label: "Créditos por cobrar", value: money(debt), icon: WalletCards, caption: "Saldo pendiente sincronizado" },
  ];
  return <div className="module-page">
    <header className="panel-intro panel-hero flex flex-col gap-5 rounded-2xl border p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between"><div className="min-w-0 space-y-2"><p className="text-xs font-medium text-muted-foreground">Minimarket Don Lucho</p><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Resumen del negocio</h1><p className="break-words text-sm text-muted-foreground">Bienvenido, {user.name}. Los indicadores permanecen disponibles sin conexión.</p></div><div className="flex flex-wrap gap-2">{user.permissions.includes("sales.create") && <Button asChild><Link href="/pos"><ShoppingCart className="size-4" />Nueva venta</Link></Button>}<Button variant="outline" asChild><Link href="/products">Productos</Link></Button></div></header>
    <section className="space-y-3"><h2 className="text-base font-semibold">Datos locales sincronizados</h2><DashboardMetrics metrics={metrics} /></section>
  </div>;
}

export function MobileProducts() {
  const products = useRows("products");
  const [query, setQuery] = useState("");
  const visible = products.filter(row => [row.name, row.sku, row.description].some(value => String(value ?? "").toLocaleLowerCase("es-PE").includes(query.toLocaleLowerCase("es-PE"))));
  return <div className="module-page"><ModuleHeader title="Productos" description="Catálogo e inventario guardados localmente." icon={Package} actions={<Button asChild variant="outline"><Link href="/inventory"><Boxes className="size-4" />Inventario</Link></Button>} /><div className="relative"><Input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar por nombre o SKU..." className="bg-card" /></div><div className={`panel-stagger ${productGrid}`}>{visible.map(product => { const low = Number(product.stock) <= Number(product.minimumStock); return <article key={product.id} className="panel-surface panel-product flex min-w-0 flex-col rounded-2xl border bg-card p-3 shadow-sm"><ProductImage src={typeof product.imageUrl === "string" ? product.imageUrl : null} alt={String(product.name)} className="panel-product-photo h-40 w-full rounded-xl" /><div className="space-y-1 px-1 pt-3"><p className="truncate text-xs text-muted-foreground">{String((product.category as { name?: string } | undefined)?.name ?? "Sin categoría")}</p><h2 className="min-h-10 break-words text-sm leading-5 font-semibold">{String(product.name)}</h2><p className="font-mono text-xs text-muted-foreground">{String(product.sku)}</p></div><div className="mt-auto space-y-3 px-1 pt-4"><div className="flex items-end justify-between gap-2"><p className="text-xl font-semibold">{money(Number(product.salePrice))}</p><Badge variant="secondary">{Number(product.stock) <= 0 ? "Sin existencias" : low ? "Stock bajo" : "Disponible"}</Badge></div><p className="border-t pt-3 text-xs text-muted-foreground">Stock: <strong className="text-foreground">{String(product.stock)} {String((product.unitOfMeasure as { symbol?: string } | undefined)?.symbol ?? "und")}</strong></p></div></article>; })}{!visible.length && <div className="col-span-full rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">No se encontraron productos sincronizados.</div>}</div></div>;
}

export function MobilePos({ user }: { user: MobileUser }) {
  const products = useRows("products"), customers = useRows("customers"), settings = useRows("settings");
  const general = customers.find(row => row.general === true);
  const searchIndex = useMemo(() => ({ products: { complete: true, rows: products.map(row => ({ id: row.id, name: String(row.name), sku: String(row.sku), code: String((row.barcodes as { code?: string }[] | undefined)?.[0]?.code ?? ""), price: String(row.salePrice), stock: String(row.stock), barcodes: ((row.barcodes as { code: string }[] | undefined) ?? []).map(barcode => ({code: barcode.code})), unit: String((row.unitOfMeasure as { symbol?: string } | undefined)?.symbol ?? "und"), imageUrl: typeof row.imageUrl === "string" ? row.imageUrl : null })) } }), [products]);
  if (!general) return <Card><CardHeader><CardTitle>El punto de venta necesita datos iniciales</CardTitle><CardDescription>Conéctate y sincroniza para descargar el cliente general y el catálogo real.</CardDescription></CardHeader></Card>;
  const customer = { id: general.id, name: nameOf(general), document: String(general.dni ?? general.ruc ?? ""), general: true };
  return <div className="module-page"><ModuleHeader title="Punto de venta" description="Registra ventas online u offline; las operaciones pendientes se envían al recuperar conexión." icon={ScanBarcode} /><Card className="panel-surface rounded-2xl border shadow-sm"><CardContent className="p-3 sm:p-4 lg:p-5"><SearchIndexProvider index={searchIndex}><Pos customerId={general.id} customers={[customer]} canCreateCustomer={user.permissions.includes("customers.create")} requireDigitalReference={Boolean(settings[0]?.requireDigitalReference)} /></SearchIndexProvider></CardContent></Card></div>;
}

type ResourceConfig = { table: string; title: string; description: string; icon: typeof ReceiptText; columns: { label: string; value: (row: StoredRow) => string }[] };
const resourceConfigs: Record<string, ResourceConfig> = {
  "/sales": { table: "sales", title: "Ventas", description: "Ventas disponibles en la réplica local.", icon: ReceiptText, columns: [{ label: "Código", value: row => String(row.code) }, { label: "Cliente", value: row => nameOf((row.customer as StoredRow | undefined) ?? row) }, { label: "Total", value: row => money(Number(row.total)) }, { label: "Fecha", value: row => dateTime(String(row.createdAt)) }] },
  "/purchases": { table: "purchases", title: "Compras", description: "Compras sincronizadas con el servidor.", icon: ClipboardList, columns: [{ label: "Código", value: row => String(row.code) }, { label: "Proveedor", value: row => nameOf((row.supplier as StoredRow | undefined) ?? row) }, { label: "Total", value: row => money(Number(row.total)) }, { label: "Fecha", value: row => dateTime(String(row.createdAt)) }] },
  "/expenses": { table: "expenses", title: "Gastos", description: "Egresos activos y anulados sincronizados.", icon: CircleDollarSign, columns: [{ label: "Concepto", value: row => String(row.description || row.reason || "Gasto") }, { label: "Categoría", value: row => String((row.category as { name?: string } | undefined)?.name ?? "—") }, { label: "Importe", value: row => money(Number(row.amount)) }, { label: "Fecha", value: row => dateTime(String(row.createdAt)) }] },
  "/cash": { table: "cash", title: "Caja", description: "Sesiones de caja sincronizadas.", icon: Banknote, columns: [{ label: "Caja", value: row => String((row.cashRegister as { name?: string } | undefined)?.name ?? "Caja") }, { label: "Estado", value: row => String(row.status) }, { label: "Apertura", value: row => dateTime(String(row.openedAt)) }, { label: "Monto", value: row => money(Number(row.openingAmount)) }] },
  "/credits": { table: "credits", title: "Créditos", description: "Saldos por cobrar disponibles offline.", icon: WalletCards, columns: [{ label: "Cliente", value: row => nameOf((row.customer as StoredRow | undefined) ?? row) }, { label: "Saldo", value: row => money(Number(row.balance)) }, { label: "Actualización", value: row => dateTime(String(row.updatedAt)) }] },
  "/audit": { table: "audit", title: "Auditoría", description: "Eventos sincronizados del sistema.", icon: History, columns: [{ label: "Acción", value: row => String(row.action) }, { label: "Módulo", value: row => String(row.module) }, { label: "Recurso", value: row => String(row.resource) }, { label: "Fecha", value: row => dateTime(String(row.createdAt)) }] },
  "/manage/users": { table: "users", title: "Usuarios", description: "Personal autorizado en el sistema.", icon: Users, columns: [{ label: "Nombre", value: row => String(row.name) }, { label: "Correo", value: row => String(row.email) }, { label: "Estado", value: row => row.active ? "Activo" : "Inactivo" }] },
};

export function MobileResource({ path }: { path: string }) {
  const config = resourceConfigs[path] ?? resourceConfigs["/sales"];
  const rows = useRows(config.table);
  return <div className="module-page"><ModuleHeader title={config.title} description={config.description} icon={config.icon} actions={path === "/sales" ? <Button asChild><Link href="/pos"><ShoppingCart className="size-4" />Nueva venta</Link></Button> : undefined} /><Card className="panel-surface rounded-2xl border shadow-sm"><CardContent className="overflow-x-auto p-0"><Table><TableHeader><TableRow>{config.columns.map(column => <TableHead key={column.label}>{column.label}</TableHead>)}</TableRow></TableHeader><TableBody>{rows.map(row => <TableRow key={row.id}>{config.columns.map(column => <TableCell key={column.label}>{column.value(row)}</TableCell>)}</TableRow>)}{!rows.length && <TableRow><TableCell colSpan={config.columns.length} className="h-32 text-center text-muted-foreground">No hay registros sincronizados.</TableCell></TableRow>}</TableBody></Table></CardContent></Card></div>;
}

export function MobileInventory() {
  const products = useRows("products");
  const sorted = [...products].sort((a, b) => Number(a.stock) - Number(b.stock));
  return <div className="module-page"><ModuleHeader title="Inventario" description="Existencias reales guardadas en SQLite." icon={Boxes} /><Card><CardContent className="overflow-x-auto p-0"><Table><TableHeader><TableRow><TableHead>Producto</TableHead><TableHead>SKU</TableHead><TableHead className="text-right">Stock</TableHead><TableHead>Estado</TableHead></TableRow></TableHeader><TableBody>{sorted.map(row => <TableRow key={row.id}><TableCell>{String(row.name)}</TableCell><TableCell>{String(row.sku)}</TableCell><TableCell className="text-right">{String(row.stock)}</TableCell><TableCell><Badge variant="secondary">{Number(row.stock) <= 0 ? "Agotado" : Number(row.stock) <= Number(row.minimumStock) ? "Bajo" : "Disponible"}</Badge></TableCell></TableRow>)}</TableBody></Table></CardContent></Card></div>;
}

export function MobileOperations({ user }: { user: MobileUser }) {
  const products = useRows("products"), suppliers = useRows("suppliers"), customers = useRows("customers"), sales = useRows("sales"), catalogs = useRows("catalogs");
  const kinds = [["purchase", "purchases.create"], ["expense", "expenses.create"], ["credit-payment", "credits.receive_payment"], ["adjustment", "inventory.adjust"], ["cancel-sale", "sales.cancel"], ["refund", "sales.refund"]].filter(([, permission]) => user.permissions.includes(permission)).map(([kind]) => kind);
  const catalog = catalogs[0] ?? {};
  return <div className="module-page"><ModuleHeader title="Operaciones" description="Las operaciones online utilizan las mismas API del sistema web." icon={Wrench} /><Card><CardHeader><CardTitle className="text-base">Registrar operación</CardTitle><CardDescription>Las operaciones que requieren validación del servidor informan claramente si no hay conexión.</CardDescription></CardHeader><CardContent><OperationForm kinds={kinds} options={{ productId: products.map(row => ({ id: row.id, name: String(row.name) })), supplierId: suppliers.map(row => ({ id: row.id, name: nameOf(row) })), customerId: customers.filter(row => !row.general).map(row => ({ id: row.id, name: nameOf(row) })), categoryId: Array.isArray(catalog.expenseCategories) ? (catalog.expenseCategories as StoredRow[]).map(row => ({ id: row.id, name: String(row.name) })) : [], saleId: sales.map(row => ({ id: row.id, name: String(row.code) })), saleItemId: [] }} /></CardContent></Card></div>;
}

export function MobileFinance() { return <div className="module-page"><ModuleHeader title="Finanzas" description="Caja y gastos reunidos en un solo módulo." icon={WalletCards} /><ModuleActions actions={[{ label: "Caja", description: "Apertura, cierre y control de efectivo.", href: "/cash", icon: Banknote }, { label: "Gastos", description: "Consulta los egresos del negocio.", href: "/expenses", icon: CircleDollarSign }]} /></div>; }

export function MobileManagement() { return <div className="module-page"><ModuleHeader title="Gestión" description="Administración, reportes y configuración." icon={Settings} /><ModuleActions actions={[{ label: "Importaciones", description: "Carga masiva mediante el servidor.", href: "/imports", icon: FileSpreadsheet }, { label: "Reportes", description: "Indicadores del negocio.", href: "/reports", icon: ChartNoAxesCombined }, { label: "Usuarios", description: "Personal autorizado.", href: "/manage/users", icon: Users }, { label: "Auditoría", description: "Eventos y cambios.", href: "/audit", icon: History }, { label: "Seguridad", description: "Vinculación y sincronización.", href: "/security", icon: ShieldCheck }]} /></div>; }

export function MobileReports() {
  const sales = useRows("sales"), expenses = useRows("expenses"), products = useRows("products");
  return <div className="module-page"><ModuleHeader title="Reportes" description="Resumen calculado con la réplica SQLite del teléfono." icon={ChartNoAxesCombined} /><DashboardMetrics metrics={[{ label: "Ventas", value: money(sales.reduce((n, row) => n + Number(row.total || 0), 0)), caption: `${sales.length} registros`, icon: ReceiptText }, { label: "Gastos", value: money(expenses.reduce((n, row) => n + Number(row.amount || 0), 0)), caption: `${expenses.length} registros`, icon: CircleDollarSign }, { label: "Productos", value: products.length.toLocaleString("es-PE"), caption: "Catálogo disponible", icon: Package }]} /></div>;
}

export function MobileSettingsPage({ security = false }: { security?: boolean }) {
  const settings = useRows("settings");
  const [server, setServer] = useState("");
  const [code, setCode] = useState("");
  const [paired, setPaired] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void Promise.all([serverStore.get(), deviceStore.get()]).then(([url, device]) => { setServer(url); setPaired(Boolean(device)); }); }, []);
  async function saveServer() { try { new URL(server); await serverStore.set(server.replace(/\/$/, "")); toast.success("Servidor guardado."); } catch { toast.error("Introduce una URL válida."); } }
  async function pair() { setBusy(true); try { await pairDevice(code); setPaired(true); setCode(""); toast.success("Teléfono vinculado correctamente."); } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo vincular."); } finally { setBusy(false); } }
  async function refresh() { setBusy(true); try { await bootstrap(); toast.success("Datos descargados a SQLite."); } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo descargar."); } finally { setBusy(false); } }
  return <div className="module-page"><ModuleHeader title={security ? "Seguridad y sincronización" : "Configuración"} description="Conexión a la instalación propia y datos locales del dispositivo." icon={security ? ShieldCheck : Settings} /><div className="grid gap-4 lg:grid-cols-2"><Card><CardHeader><CardTitle className="text-base">Servidor de la empresa</CardTitle><CardDescription>No depende de una URL fija de Vercel. Utiliza la instalación configurada por el negocio.</CardDescription></CardHeader><CardContent className="space-y-3"><Input value={server} onChange={event => setServer(event.target.value)} type="url" /><Button onClick={() => void saveServer()}>Guardar servidor</Button></CardContent></Card><Card><CardHeader><CardTitle className="text-base">Réplica local SQLite</CardTitle><CardDescription>{paired ? "Dispositivo autorizado para sincronización bidireccional." : "Genera un código desde Seguridad en la web e introdúcelo aquí una sola vez."}</CardDescription></CardHeader><CardContent className="space-y-3">{!paired && <><Input value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" placeholder="Código de 8 dígitos" /><Button disabled={busy || code.length !== 8} onClick={() => void pair()}>Vincular teléfono</Button></>}<Button variant="outline" disabled={busy} onClick={() => void refresh()}><RefreshCw className={busy ? "animate-spin" : ""} />Descargar datos ahora</Button>{settings[0] && <p className="text-sm text-muted-foreground">Negocio: <strong className="text-foreground">{String(settings[0].businessName)}</strong></p>}</CardContent></Card></div></div>;
}

export function MobileOnlineModule({ path }: { path: string }) {
  const titles: Record<string, [string, string, typeof FileSpreadsheet]> = { "/imports": ["Importaciones", "Las cargas XLSX y CSV se ejecutan contra la API existente cuando hay conexión.", FileSpreadsheet], "/manage/roles": ["Roles y permisos", "La administración de permisos permanece protegida por el servidor.", ShieldCheck] };
  const [title, description, Icon] = titles[path] ?? ["Módulo", "Funcionalidad conectada al sistema principal.", AlertTriangle];
  return <div className="module-page"><ModuleHeader title={title} description={description} icon={Icon} /><Card><CardContent className="p-6 text-sm text-muted-foreground"><p>Este módulo está accesible desde Android y conserva las validaciones y permisos del backend. Conéctate al servidor configurado para realizar cambios administrativos.</p></CardContent></Card></div>;
}
