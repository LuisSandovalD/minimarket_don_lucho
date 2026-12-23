import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { AppError } from "@/lib/errors";

// Explicit allowlist. Authentication, roles, device secrets, tokens, recovery,
// sessions, rate limits and replication internals are never replicated.
export const TABLES = [
  "LocalAsset", "BusinessSettings", "Sequence", "ProductCategory", "Brand", "UnitOfMeasure",
  "Supplier", "Customer", "CashRegister", "ExpenseCategory", "Product", "ProductBarcode",
  "ProductUnitConversion", "ProductPriceHistory", "ProductBatch", "CustomerCredit",
  "CashSession", "Purchase", "PurchaseItem", "Sale", "SaleItem", "SalePayment", "SaleRefund",
  "SaleRefundItem", "InventoryMovement", "StockCount", "StockCountItem", "CreditMovement",
  "CreditPayment", "CreditPaymentAllocation", "SaleBatchAllocation", "CashMovement",
  "Expense", "Promotion", "PromotionProduct", "ImportJob", "ImportError",
  "CreditCollectionPlan", "CreditCollectionDue", "Operation", "AuditLog",
] as const;
export type Table = typeof TABLES[number];
export type Row = Record<string, unknown>;
export type Snapshot = Record<Table, Row[]>;
export const REPLICA_VERSION = 2;
// The wire protocol uses small blocks; these are aggregate resource guards,
// not HTTP request limits. Never truncate an exchange.
export const MAX_SNAPSHOT_BYTES = 96 * 1024 * 1024;
export const MAX_SNAPSHOT_ROWS = 150_000;
export const LEGACY_SNAPSHOT_BYTES = 3_500_000;

const models = Prisma.dmmf.datamodel.models;
export const metadata = Object.fromEntries(TABLES.map(name => {
  const model = models.find(model => model.name === name);
  if (!model) throw Error("Modelo de réplica inexistente: " + name);
  const fields = model.fields.filter(field => field.kind !== "object");
  const pk = model.primaryKey?.fields ?? fields.filter(field => field.isId).map(field => field.name);
  if (!pk.length) throw Error("Modelo sin clave primaria: " + name);
  const relations = model.fields.filter(field => field.kind === "object" && field.relationFromFields?.length)
    .map(field => ({ table: field.type, fields: field.relationFromFields!, target: field.relationToFields! }));
  const unique = [...fields.filter(field => field.isUnique).map(field => [field.name]), ...model.uniqueFields];
  return [name, { fields, pk, relations, unique }];
})) as unknown as Record<Table, {
  fields: (typeof models)[number]["fields"][number][];
  pk: readonly string[];
  relations: { table: string; fields: readonly string[]; target: readonly string[] }[];
  unique: readonly (readonly string[])[];
}>;

export function stable(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  const record = value as Row;
  return "{" + Object.keys(record).sort().map(key => JSON.stringify(key) + ":" + stable(record[key])).join(",") + "}";
}
export function digest(value: unknown) { return createHash("sha256").update(stable(value)).digest("hex"); }
export function keyOf(table: Table, row: Row) {
  return stable(metadata[table].pk.map(key => row[key]));
}
export const naturalFields: Partial<Record<Table, string>> = {
  ProductCategory: "slug", Brand: "name", UnitOfMeasure: "symbol",
  CashRegister: "name", ExpenseCategory: "name", CustomerCredit: "customerId",
};
export function logicalId(table: Table, row: Row) {
  const field = naturalFields[table];
  if (field) return "mdl-" + digest([table, row[field]]);
  if (table === "Customer" && row.general === true) return "mdl-" + digest(["Customer", "GENERAL"]);
  return row.id;
}
export function userKey(email: string) { return "mdl-user-" + digest(email.trim().toLowerCase()); }
export function isTable(value: string): value is Table { return (TABLES as readonly string[]).includes(value); }

export function comparable(table: Table, row: Row | undefined) {
  if (!row) return null;
  const clean = { ...row };
  // These are node-local bookkeeping fields rather than business values.
  for (const field of ["updatedAt", "syncVersion", "originDeviceId"]) delete clean[field];
  // Independently seeded catalogs use different insertion timestamps.
  if (naturalFields[table] || (table === "Customer" && row.general === true)) delete clean.createdAt;
  return clean;
}
export function equalRow(table: Table, left: Row | undefined, right: Row | undefined) {
  return stable(comparable(table, left)) === stable(comparable(table, right));
}
export function revision(snapshot: Snapshot) {
  return digest(TABLES.map(table => [table, snapshot[table].slice().sort((a,b) => keyOf(table,a).localeCompare(keyOf(table,b))).map(row => comparable(table,row))]));
}
export function checkSize(snapshot: Snapshot) {
  if (TABLES.reduce((n,t) => n + snapshot[t].length, 0) > MAX_SNAPSHOT_ROWS ||
      Buffer.byteLength(JSON.stringify(snapshot)) > MAX_SNAPSHOT_BYTES) {
    throw new AppError("REPLICA_TOO_LARGE", "La réplica supera el límite de seguridad de 96 MiB o 150 000 registros. No se modificó ningún registro.", 413);
  }
}
export function ensureSnapshot(input: unknown): Snapshot {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new AppError("INVALID_REPLICA", "Datos de réplica inválidos.");
  const source = input as Record<string, unknown>;
  if (Object.keys(source).length !== TABLES.length || Object.keys(source).some(key => !isTable(key))) throw new AppError("INVALID_REPLICA", "La réplica no coincide con el esquema comercial.");
  for (const table of TABLES) {
    const rows = source[table];
    if (!Array.isArray(rows)) throw new AppError("INVALID_REPLICA", "Falta la tabla " + table);
    const fields = metadata[table].fields;
    for (const row of rows) {
      if (!row || typeof row !== "object" || Array.isArray(row) || Object.keys(row).length !== fields.length) throw new AppError("INVALID_REPLICA", "Registro incompleto en " + table);
      for (const field of fields) {
        if (!Object.hasOwn(row, field.name) || (field.isRequired && row[field.name] == null)) throw new AppError("INVALID_REPLICA", "Campo inválido en " + table);
      }
      for (const key of metadata[table].pk) if (typeof row[key] !== "string" || !row[key] || row[key].length > 300) throw new AppError("INVALID_REPLICA", "Identidad inválida en " + table);
      if (table === "Sequence" && (typeof row.value !== "string" || !/^\d{1,19}$/.test(row.value))) throw new AppError("INVALID_REPLICA", "Secuencia inválida.");
      if (table === "LocalAsset" && (
        !["image/jpeg","image/png","image/webp"].includes(row.contentType) ||
        typeof row.data !== "string" || !/^\\x[0-9a-f]+$/i.test(row.data) ||
        !((row.contentType === "image/jpeg" && row.data.startsWith("\\xffd8ff")) ||
          (row.contentType === "image/png" && row.data.startsWith("\\x89504e470d0a1a0a")) ||
          (row.contentType === "image/webp" && row.data.startsWith("\\x52494646") && row.data.slice(18,26) === "57454250"))
      )) throw new AppError("INVALID_REPLICA", "Imagen inválida en la réplica.");
    }
  }
  const snapshot = source as Snapshot;
  checkSize(snapshot);
  validateUnique(snapshot);
  return snapshot;
}
export function validateUnique(snapshot: Snapshot) {
  // The business service permits at most one open cash session per cashier
  // and register. Independent offline opens must be reconciled explicitly.
  for (const field of ["userId","cashRegisterId"]) {
    const open = new Set<unknown>();
    for (const row of snapshot.CashSession.filter(row=>row.status==="OPEN")) {
      if(open.has(row[field])) throw new AppError("REPLICA_CONFLICT","Hay dos cajas abiertas para el mismo usuario o caja registradora. Cierra la sesión correspondiente en uno de los sistemas antes de conciliar.",409);
      open.add(row[field]);
    }
  }
  for (const table of TABLES) {
    for (const fields of [metadata[table].pk, ...metadata[table].unique]) {
      const seen = new Set<string>();
      for (const row of snapshot[table]) {
        const values = fields.map(field => row[field]);
        if (values.some(value => value == null)) continue;
        const key = stable(values);
        if (seen.has(key)) throw new AppError("REPLICA_CONFLICT", `Identidad o código repetido en ${table} (${fields.join(", ")}). No se sobrescribió ningún registro.`, 409);
        seen.add(key);
      }
    }
  }
}
