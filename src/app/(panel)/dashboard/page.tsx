import Link from "next/link";
import { ArrowUpRight, Banknote, Boxes, CalendarDays, ChartNoAxesCombined, CircleDollarSign, PackageX, ReceiptText, ShoppingCart, WalletCards } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { money } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DashboardTrend } from "@/components/dashboard/dashboard-charts";
import { DashboardPeriodFilter } from "@/components/dashboard/dashboard-period-filter";
import { HorizontalBarChart } from "@/components/charts/horizontal-bar-chart";
import { DashboardMetrics } from "@/components/dashboard/dashboard-metrics";
import { dashboardVisibility, loadDashboard } from "@/modules/dashboard/data";
import { CreditAlerts } from "@/components/credits/credit-summary";
import { loadCreditAlerts } from "@/modules/credits/data";
import { dashboardPeriod, periodLabel, type DashboardSearch } from "@/modules/dashboard/period";

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<DashboardSearch> }) {
  const user = await requirePermission("dashboard.view");
  const period = dashboardPeriod(user.roles, await searchParams);
  const access = dashboardVisibility(user.permissions);
  const [data, creditAlerts] = await Promise.all([loadDashboard(period, access), user.permissions.includes("credits.view") ? loadCreditAlerts() : null]);
  const showPeriod = access.sales || access.expenses;
  const stats = [
    ...(access.sales ? [
      { label: "Ventas netas", value: money(data.sales.toString()), icon: CircleDollarSign, caption: "Después de devoluciones", primary: true },
      { label: "Operaciones", value: data.operations.toLocaleString("es-PE"), icon: ShoppingCart, caption: "Ventas vigentes del período" },
      { label: "Ticket promedio", value: money(data.average.toString()), icon: ReceiptText, caption: "Venta neta por operación" }
    ] : []),
    ...(access.expenses ? [
      { label: "Gastos", value: money(data.expenses.toString()), icon: Banknote, caption: "Gastos activos del período" }
    ] : []),
    ...(access.sales && access.expenses && user.permissions.includes("reports.profit") ? [
      { label: "Ventas menos gastos", value: money(data.sales.minus(data.expenses).toString()), icon: ChartNoAxesCombined, caption: "Antes del costo de mercadería" }
    ] : [])
  ];
  const current = [
    ...(access.inventory ? [
      { label: "Stock bajo", value: data.lowStock.toLocaleString("es-PE"), icon: Boxes, caption: "En su mínimo o por debajo" },
      { label: "Sin existencias", value: data.emptyStock.toLocaleString("es-PE"), icon: PackageX, caption: "Stock en cero o negativo" }
    ] : []),
    ...(access.credits ? [
      { label: "Créditos por cobrar", value: money(data.debt.toString()), icon: WalletCards, caption: "Saldo pendiente total" }
    ] : [])
  ];

  return (
    <div className="module-page">
      <header className="panel-intro panel-hero flex flex-col gap-5 rounded-2xl border p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Minimarket Don Lucho</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{period.canSelectDates ? "Resumen del negocio" : "Resumen operativo"}</h1>
          <p className="break-words text-sm text-muted-foreground">Bienvenido, {user.name}. Consulta la actividad de tu negocio.</p>
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><CalendarDays aria-hidden="true" className="size-4"/>{period.canSelectDates ? periodLabel(period.from, period.to) : `Hoy · ${periodLabel(period.today, period.today)}`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user.permissions.includes("sales.create")&&<Button asChild><Link href="/sales/new"><ShoppingCart className="size-4"/>Nueva venta</Link></Button>}
          {user.permissions.includes("products.view")&&<Button variant="outline" asChild><Link href="/products">Productos<ArrowUpRight className="size-4"/></Link></Button>}
        </div>
      </header>

      {creditAlerts && <CreditAlerts summary={creditAlerts}/>}
      {period.canSelectDates && <DashboardPeriodFilter key={`${period.mode}:${period.from}:${period.to}:${period.error ?? ""}`} from={period.from} to={period.to} today={period.today} monthStart={period.monthStart} mode={period.mode} error={period.error}/>}
      {showPeriod && <section aria-labelledby="dashboard-period-metrics" className="space-y-3">
        <h2 id="dashboard-period-metrics" className="text-base font-semibold">Indicadores del período</h2>
        <DashboardMetrics metrics={stats}/>
      </section>}

      {showPeriod && <section aria-label="Actividad del período" className={access.sales?"panel-stagger grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]":"panel-stagger grid min-w-0 gap-4"}>
        <DashboardTrend points={data.trend} granularity={period.granularity} showSales={access.sales} showExpenses={access.expenses}/>
        {access.sales && <HorizontalBarChart title="Métodos de pago" description="Importes de ventas vigentes antes de devoluciones. Incluye fiados." empty="Sin pagos registrados en este período." rows={data.payments} color="bg-muted-foreground"/>}
      </section>}

      {current.length>0 && <section aria-labelledby="dashboard-current" className="space-y-3">
        <h2 id="dashboard-current" className="text-base font-semibold">Situación actual</h2>
        <DashboardMetrics metrics={current}/>
      </section>}
      {(access.sales || access.inventory)&&<section aria-label="Detalle de productos" className={access.sales&&access.inventory?"panel-stagger grid min-w-0 gap-4 lg:grid-cols-2":"panel-stagger grid min-w-0 gap-4"}>
        {access.sales&&<HorizontalBarChart title="Productos con mayores ventas" description="Los seis productos con mayor importe vendido, después de descuentos y devoluciones." empty="Sin ventas de productos en este período." rows={data.products} color="bg-foreground/75"/>}
        {access.inventory&&<HorizontalBarChart title="Categorías con más productos por reponer" description="Las seis categorías con más productos en su stock mínimo o por debajo." empty="No hay productos en stock bajo." rows={data.stock} color="bg-muted-foreground"/>}
      </section>}
      {!showPeriod && !current.length && <p className="rounded-xl bg-muted p-5 text-sm text-muted-foreground">Tu rol aún no tiene indicadores disponibles.</p>}
    </div>
  );
}
