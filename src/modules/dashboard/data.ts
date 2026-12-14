import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { PAYMENT_LABELS } from "@/lib/payment-methods";
import { money } from "@/lib/utils";
import type { DashboardPeriod } from "./period";

const decimal = (value: number | string | Prisma.Decimal = 0) => new Prisma.Decimal(value);

const bucketLabels = {
  hour: new Intl.DateTimeFormat("es-PE", { timeZone: "UTC", hour: "2-digit", hourCycle: "h23" }),
  day: new Intl.DateTimeFormat("es-PE", { timeZone: "UTC", day: "numeric", month: "short" }),
  week: new Intl.DateTimeFormat("es-PE", { timeZone: "UTC", day: "numeric", month: "short" }),
  month: new Intl.DateTimeFormat("es-PE", { timeZone: "UTC", month: "short", year: "2-digit" }),
  year: new Intl.DateTimeFormat("es-PE", { timeZone: "UTC", year: "numeric" })
};

export function dashboardVisibility(permissions: string[]) {
  return {
    sales: permissions.includes("sales.view") || permissions.includes("reports.sales"),
    expenses: permissions.includes("expenses.view") || permissions.includes("reports.profit"),
    credits: permissions.includes("credits.view") || permissions.includes("reports.credits"),
    inventory: permissions.includes("inventory.view") || permissions.includes("reports.inventory")
  };
}

export async function loadDashboard(period: DashboardPeriod, access: ReturnType<typeof dashboardVisibility>) {
  const { start, end, from, to, granularity } = period;
  const dateRange = { gte: start, lt: end };
  const salesWhere: Prisma.SaleWhereInput = { createdAt: dateRange, status: { notIn: ["CANCELLED", "REFUNDED"] } };
  const utcStart = Prisma.sql`(${start.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
  const utcEnd = Prisma.sql`(${end.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
  const saleFilter = Prisma.sql`s."createdAt" >= ${utcStart} AND s."createdAt" < ${utcEnd}
    AND s.status NOT IN ('CANCELLED', 'REFUNDED')`;
  const bucket = (timestamp: Prisma.Sql) =>
    Prisma.sql`date_trunc(${granularity}, (${timestamp} AT TIME ZONE 'UTC') AT TIME ZONE 'America/Lima')`;
  const interval = `1 ${granularity}`;
  const entries = [
    ...(access.sales ? [Prisma.sql`
      SELECT ${bucket(Prisma.sql`s."createdAt"`)} AS bucket,
        GREATEST(s.total - COALESCE(r.amount, 0), 0) AS sales, 0::numeric AS expenses, 1 AS operations
      FROM "Sale" s
      LEFT JOIN (SELECT "saleId", SUM(amount) AS amount FROM "SaleRefund" GROUP BY "saleId") r ON r."saleId" = s.id
      WHERE ${saleFilter}
    `] : []),
    ...(access.expenses ? [Prisma.sql`
      SELECT ${bucket(Prisma.sql`e."createdAt"`)} AS bucket,
        0::numeric AS sales, e.amount AS expenses, 0 AS operations
      FROM "Expense" e
      WHERE e."createdAt" >= ${utcStart} AND e."createdAt" < ${utcEnd} AND e.status = 'ACTIVE'
    `] : [])
  ];

  const [series, payments, products, stock, debt] = await Promise.all([
    entries.length && db.$queryRaw<{ date: string; sales: Prisma.Decimal; expenses: Prisma.Decimal; operations: bigint }[]>`
      WITH entries AS (${Prisma.join(entries, " UNION ALL ")}),
      totals AS (
        SELECT bucket, SUM(sales) AS sales, SUM(expenses) AS expenses, SUM(operations) AS operations
        FROM entries GROUP BY bucket
      )
      SELECT to_char(b.bucket, 'YYYY-MM-DD"T"HH24:MI:SS') AS date,
        COALESCE(t.sales, 0) AS sales, COALESCE(t.expenses, 0) AS expenses,
        COALESCE(t.operations, 0) AS operations
      FROM generate_series(
        date_trunc(${granularity}, ${from}::timestamp),
        date_trunc(${granularity}, ${to}::date + time '23:59:59'),
        ${interval}::interval
      ) b(bucket)
      LEFT JOIN totals t ON t.bucket = b.bucket
      ORDER BY b.bucket
    `,
    access.sales && db.salePayment.groupBy({
      by: ["method"], where: { sale: salesWhere }, _sum: { amount: true },
      orderBy: [{ _sum: { amount: "desc" } }, { method: "asc" }]
    }),
    access.sales && db.$queryRaw<{ id: string; name: string; amount: Prisma.Decimal }[]>`
      SELECT p.id, p.name, SUM(GREATEST(
        CASE WHEN s.subtotal > 0 THEN i.subtotal * s.total / s.subtotal ELSE 0 END
        - COALESCE(r.amount, 0), 0
      )) AS amount
      FROM "SaleItem" i JOIN "Sale" s ON s.id = i."saleId"
      JOIN "Product" p ON p.id = i."productId"
      LEFT JOIN (SELECT "saleItemId", SUM(amount) AS amount FROM "SaleRefundItem" GROUP BY "saleItemId") r ON r."saleItemId" = i.id
      WHERE ${saleFilter}
      GROUP BY p.id, p.name
      ORDER BY amount DESC, p.name, p.id
      LIMIT 6
    `,
    access.inventory && db.$queryRaw<{ id: string | null; name: string; low: bigint; empty: bigint }[]>`
      SELECT c.id, COALESCE(c.name, 'Sin categoría') AS name,
        COUNT(*) FILTER (WHERE p.stock <= p."minimumStock") AS low,
        COUNT(*) FILTER (WHERE p.stock <= 0) AS empty
      FROM "Product" p LEFT JOIN "ProductCategory" c ON c.id = p."categoryId"
      WHERE p.active AND p."deletedAt" IS NULL
      GROUP BY c.id, c.name ORDER BY low DESC, name, c.id
    `,
    access.credits && db.customerCredit.aggregate({ _sum: { balance: true } })
  ]);

  const buckets = series || [];
  const sales = buckets.reduce((total, item) => total.plus(item.sales), decimal());
  const expenses = buckets.reduce((total, item) => total.plus(item.expenses), decimal());
  const operations = buckets.reduce((total, item) => total + Number(item.operations), 0);
  return {
    sales, expenses, operations, average: operations ? sales.div(operations) : decimal(),
    debt: debt ? debt._sum.balance ?? decimal() : decimal(),
    lowStock: (stock || []).reduce((total, item) => total + Number(item.low), 0),
    emptyStock: (stock || []).reduce((total, item) => total + Number(item.empty), 0),
    trend: buckets.map(item => {
      const date = new Date(item.date + "Z");
      return {
        id: item.date,
        label: bucketLabels[granularity].format(date),
        detail: granularity === "hour" ? bucketLabels.hour.format(date) + ":00" : bucketLabels[granularity].format(date),
        sales: Number(item.sales), expenses: Number(item.expenses)
      };
    }),
    payments: (payments || []).map(item => ({
      id: item.method, label: PAYMENT_LABELS[item.method] ?? item.method, value: Number(item._sum.amount), display: money(Number(item._sum.amount))
    })).filter(item => item.value > 0),
    products: (products || []).map(item => ({
      id: item.id, label: item.name, value: Number(item.amount), display: money(Number(item.amount))
    })).filter(item => item.value > 0),
    stock: (stock || []).filter(item => item.low > 0n).slice(0, 6).map(item => ({
      id: item.id ?? "uncategorized", label: item.name, value: Number(item.low), display: Number(item.low).toLocaleString("es-PE")
    }))
  };
}
