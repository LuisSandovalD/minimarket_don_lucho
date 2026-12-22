import { writeFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";

const TABLES = [
  "User", "Role", "Permission", "ProductCategory", "Brand", "UnitOfMeasure",
  "Product", "ProductBarcode", "Supplier", "Purchase", "PurchaseItem",
  "InventoryMovement", "Customer", "CustomerCredit", "CreditMovement",
  "CreditPayment", "Sale", "SaleItem", "SalePayment", "CashRegister",
  "CashSession", "CashMovement", "Expense", "AuditLog", "BusinessSettings",
];

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Falta ${name}.`);
  return value;
}

function jsonValue(_key, value) {
  return typeof value === "bigint" ? value.toString() : value;
}

async function existingTables(db) {
  const rows = await db.$queryRaw`
    SELECT table_name AS "name"
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  `;
  return new Set(rows.map(({ name }) => name));
}

async function countTables(db) {
  const existing = await existingTables(db);
  const counts = {};
  for (const table of TABLES) {
    if (!existing.has(table)) {
      counts[table] = null;
      continue;
    }
    const [{ count }] = await db.$queryRawUnsafe(`SELECT COUNT(*)::bigint AS count FROM "${table}"`);
    counts[table] = count;
  }
  return { counts, existing };
}

async function duplicateKeys(db, existing) {
  const definitions = [
    ["Product", "sku"],
    ["ProductBarcode", "code"],
    ["Customer", "dni"],
    ["Customer", "ruc"],
    ["Supplier", "ruc"],
    ["User", "email"],
  ];
  const result = {};
  for (const [table, column] of definitions) {
    const key = `${table}.${column}`;
    if (!existing.has(table)) {
      result[key] = null;
      continue;
    }
    result[key] = await db.$queryRawUnsafe(
      `SELECT "${column}" AS value, COUNT(*)::bigint AS count FROM "${table}" WHERE "${column}" IS NOT NULL AND BTRIM("${column}") <> '' GROUP BY "${column}" HAVING COUNT(*) > 1 ORDER BY COUNT(*) DESC, "${column}" LIMIT 100`,
    );
  }
  return result;
}

async function commercialKeys(db) {
  const [products, customers, suppliers, users] = await Promise.all([
    db.product.findMany({ select: { id: true, sku: true, name: true, updatedAt: true, deletedAt: true } }),
    db.customer.findMany({ select: { id: true, dni: true, ruc: true, firstName: true, lastName: true, legalName: true, updatedAt: true, deletedAt: true } }),
    db.supplier.findMany({ select: { id: true, ruc: true, legalName: true, updatedAt: true, deletedAt: true } }),
    db.user.findMany({ select: { id: true, email: true, name: true, updatedAt: true, deletedAt: true } }),
  ]);
  return { products, customers, suppliers, users };
}

function normalized(value) {
  return typeof value === "string" ? value.trim().toLocaleLowerCase("es-PE") : "";
}

function compareBy(left, right, keyOf, summaryOf) {
  const leftMap = new Map(left.map(item => [keyOf(item), item]).filter(([key]) => key));
  const rightMap = new Map(right.map(item => [keyOf(item), item]).filter(([key]) => key));
  const shared = [...leftMap.keys()].filter(key => rightMap.has(key));
  return {
    shared: shared.map(key => ({ key, remote: summaryOf(leftMap.get(key)), local: summaryOf(rightMap.get(key)) })),
    remoteOnly: [...leftMap.keys()].filter(key => !rightMap.has(key)),
    localOnly: [...rightMap.keys()].filter(key => !leftMap.has(key)),
  };
}

async function integrity(db, existing) {
  const query = async sql => (await db.$queryRawUnsafe(sql))[0];
  const result = {};
  if (existing.has("Sale")) result.sales = await query('SELECT COUNT(*)::bigint AS count, COALESCE(SUM("total"),0)::text AS total, COALESCE(SUM("paidAmount"),0)::text AS paid, COALESCE(SUM("creditAmount"),0)::text AS credit FROM "Sale"');
  if (existing.has("InventoryMovement")) result.inventoryMovements = await query('SELECT COUNT(*)::bigint AS count, COALESCE(SUM("quantity"),0)::text AS net_quantity FROM "InventoryMovement"');
  if (existing.has("Product")) result.productStock = await query('SELECT COALESCE(SUM("stock"),0)::text AS stock FROM "Product" WHERE "deletedAt" IS NULL');
  if (existing.has("CustomerCredit")) result.customerCredit = await query('SELECT COUNT(*)::bigint AS count, COALESCE(SUM("balance"),0)::text AS balance FROM "CustomerCredit"');
  if (existing.has("CreditPayment")) result.creditPayments = await query('SELECT COUNT(*)::bigint AS count, COALESCE(SUM("amount"),0)::text AS amount FROM "CreditPayment"');
  return result;
}

async function inspect(db) {
  const { counts, existing } = await countTables(db);
  const [duplicates, keys, totals] = await Promise.all([
    duplicateKeys(db, existing),
    commercialKeys(db),
    integrity(db, existing),
  ]);
  return { counts, duplicates, keys, totals };
}

const remote = new PrismaClient({ datasourceUrl: required("REMOTE_DATABASE_URL") });
const local = new PrismaClient({ datasourceUrl: required("LOCAL_DATABASE_URL") });

try {
  const [remoteData, localData] = await Promise.all([inspect(remote), inspect(local)]);
  const report = {
    generatedAt: new Date().toISOString(),
    mode: "dry-run",
    warning: "Este informe no decide qué registro prevalece ni modifica datos.",
    counts: { remote: remoteData.counts, local: localData.counts },
    duplicates: { remote: remoteData.duplicates, local: localData.duplicates },
    totals: { remote: remoteData.totals, local: localData.totals },
    reconciliation: {
      productsBySku: compareBy(remoteData.keys.products, localData.keys.products, item => normalized(item.sku), item => ({ id: item.id, name: item.name, updatedAt: item.updatedAt, deletedAt: item.deletedAt })),
      customersByDocument: compareBy(remoteData.keys.customers, localData.keys.customers, item => normalized(item.dni || item.ruc), item => ({ id: item.id, name: item.legalName || [item.firstName, item.lastName].filter(Boolean).join(" "), updatedAt: item.updatedAt, deletedAt: item.deletedAt })),
      suppliersByRuc: compareBy(remoteData.keys.suppliers, localData.keys.suppliers, item => normalized(item.ruc), item => ({ id: item.id, name: item.legalName, updatedAt: item.updatedAt, deletedAt: item.deletedAt })),
      usersByEmail: compareBy(remoteData.keys.users, localData.keys.users, item => normalized(item.email), item => ({ id: item.id, name: item.name, updatedAt: item.updatedAt, deletedAt: item.deletedAt })),
    },
  };
  const serialized = `${JSON.stringify(report, jsonValue, 2)}\n`;
  if (process.env.RECONCILIATION_OUTPUT) await writeFile(process.env.RECONCILIATION_OUTPUT, serialized, { encoding: "utf8", flag: "wx" });
  else process.stdout.write(serialized);
} finally {
  await Promise.allSettled([remote.$disconnect(), local.$disconnect()]);
}
