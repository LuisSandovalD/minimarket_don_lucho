import { Banknote, Boxes, CalendarDays, ChartNoAxesCombined, CircleDollarSign, PackageX, ReceiptText, ShoppingCart, WalletCards } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { money } from "@/lib/utils";
import { DashboardTrend } from "@/components/dashboard-charts";
import { DashboardPeriodFilter } from "@/components/dashboard-period-filter";
import { HorizontalBarChart } from "@/components/charts/horizontal-bar-chart";
import { Card, CardContent } from "@/components/ui/card";
import { dashboardVisibility, loadDashboard } from "@/modules/dashboard/data";
import { dashboardPeriod, periodLabel, type DashboardSearch } from "@/modules/dashboard/period";

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<DashboardSearch> }) {
  const user = await requirePermission("dashboard.view");
  const period = dashboardPeriod(user.roles, await searchParams);
  const access = dashboardVisibility(user.permissions);
  const data = await loadDashboard(period, access);
  const showPeriod = access.sales || access.expenses;
  const stats = [
    ...(access.sales ? [
      { label: "Ventas netas", value: money(data.sales.toString()), icon: CircleDollarSign, caption: "Después de devoluciones" },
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

  function renderStats(cards: typeof stats) {
    return cards.map(({ label, value, icon: Icon, caption }) => (
      <Card key={label} className="shadow-sm">
        <CardContent className="flex items-start justify-between gap-3 px-5">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-2 break-words text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{caption}</p>
          </div>
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
            <Icon className="size-5" aria-hidden="true" />
          </div>
        </CardContent>
      </Card>
    ));
  }

  return (
    <div className="min-w-0 space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {period.canSelectDates ? "Resumen del negocio" : "Resumen operativo"}
        </h1>
        <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarDays aria-hidden="true" className="size-4" />
          {period.canSelectDates ? periodLabel(period.from, period.to) : `Hoy · ${periodLabel(period.today, period.today)}`}
        </p>
      </header>

      {period.canSelectDates && (
        <DashboardPeriodFilter key={`${period.mode}:${period.from}:${period.to}:${period.error ?? ""}`}
          from={period.from} to={period.to} today={period.today} monthStart={period.monthStart} mode={period.mode} error={period.error} />
      )}

      {showPeriod && (
        <>
          <section aria-label="Indicadores del período" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {renderStats(stats)}
          </section>
          <DashboardTrend points={data.trend} granularity={period.granularity} showSales={access.sales} showExpenses={access.expenses} />
        </>
      )}

      {access.sales && (
        <section aria-label="Detalle de ventas del período" className="grid gap-5 lg:grid-cols-2">
          <HorizontalBarChart title="Productos con mayores ventas" description="Los seis productos con mayor importe vendido, después de descuentos y devoluciones."
            empty="Sin ventas de productos en este período." rows={data.products} />
          <HorizontalBarChart title="Métodos de pago" description="Importes registrados en las ventas vigentes antes de devoluciones. Incluye fiados."
            empty="Sin pagos registrados en este período." rows={data.payments} color="bg-chart-3" />
        </section>
      )}

      {current.length > 0 && (
        <section aria-labelledby="dashboard-current" className="space-y-3">
          <h2 id="dashboard-current" className="text-lg font-semibold">Situación actual</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{renderStats(current)}</div>
          {access.inventory && <HorizontalBarChart title="Categorías con más productos por reponer"
            description="Las seis categorías con más productos en su stock mínimo o por debajo."
            empty="No hay productos en stock bajo." rows={data.stock} color="bg-chart-5" />}
        </section>
      )}

      {!showPeriod && !current.length && <p className="rounded-xl bg-muted p-5 text-sm text-muted-foreground">Tu rol aún no tiene indicadores disponibles.</p>}
    </div>
  );
}
