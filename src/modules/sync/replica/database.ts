import type { Prisma } from "@prisma/client";
import { AppError } from "@/lib/errors";
import { TABLES, type Row, type Snapshot, type Table, metadata, logicalId, userKey, keyOf, equalRow, ensureSnapshot, revision, MAX_SNAPSHOT_ROWS, MAX_SNAPSHOT_BYTES } from "./model";

const quote = (name: string) => '"' + name.replace(/"/g, '""') + '"';
type IdMap = Map<string, string>;
type Capture = { snapshot: Snapshot; physical: Record<Table, IdMap>; userPhysical: IdMap };
type Mappings = Record<string, IdMap>;
const businessAudit = "'products','customers','credits','cash','sales','operations','settings','inventory','imports','purchases','suppliers','reports'";

function referenceTable(raw: unknown): Table | undefined {
  if (typeof raw !== "string") return;
  return TABLES.find(table => table.toLowerCase() === raw.toLowerCase());
}
function translateRefs(table: Table, row: Row, ids: Mappings, strict: boolean): Row {
  const result = { ...row };
  const translate = (field: string, target: string, required = true) => {
    const value = row[field];
    if (value == null) return;
    const map = ids[target];
    const mapped = map?.get(String(value));
    if (mapped) result[field] = mapped;
    else if (required && strict) {
      const detail = target === "User"
        ? "Existe una operación de un usuario que no está registrado con el mismo correo en ambos sistemas."
        : `Falta una dependencia de ${table} en ${target}.`;
      throw new AppError("REPLICA_DEPENDENCY", detail + " No se sobrescribieron los datos.", 409);
    }
  };
  for (const relation of metadata[table].relations) {
    if (relation.fields.length !== 1 || relation.target[0] !== "id") throw Error("Relación de réplica no soportada");
    translate(relation.fields[0], relation.table);
  }
  if (table === "Operation") translate("userId","User");
  if (table === "AuditLog") {
    const target = referenceTable(row.resource);
    if (target) translate("resourceId",target,false);
  }
  if (["InventoryMovement","CreditMovement","CashMovement"].includes(table)) {
    const target = referenceTable(row.referenceType);
    if (target) translate("referenceId",target,false);
  }
  return result;
}

function rawQuery(table: Table) {
  const cast = metadata[table].fields.filter(field => ["Decimal","BigInt","Bytes"].includes(field.type));
  const suffix = cast.length ? " || jsonb_build_object(" + cast.map(field => `'${field.name}', t.${quote(field.name)}::text`).join(",") + ")" : "";
  // Do not replicate authentication or administrative audit history.
  const filter = table === "AuditLog" ? ` WHERE t."module" IN (${businessAudit})` : "";
  return `(SELECT '${table}' AS "table", to_jsonb(t)${suffix} AS "row" FROM ${quote(table)} t${filter} LIMIT ${MAX_SNAPSHOT_ROWS + 1})`;
}

export async function capture(tx: Prisma.TransactionClient): Promise<Capture> {
  const rows: {table:Table;row:Row}[]=[];
  // Keep image bytes out of the large UNION query. Page by stable primary key
  // within the same serializable snapshot; no row can be skipped or duplicated.
  const tables=TABLES.filter(table=>table!=="LocalAsset");
  for(let i=0;i<tables.length;i+=8) {
    const group=await tx.$queryRawUnsafe<{table:Table;row:Row}[]>(tables.slice(i,i+8).map(rawQuery).join(" UNION ALL "));
    for(const item of group)rows.push(item);
    if(rows.length>MAX_SNAPSHOT_ROWS)throw new AppError("REPLICA_TOO_LARGE","Hay demasiados registros para una conciliación atómica.",413);
  }
  let cursor:string|null=null;
  let assetBytes=0;
  while(true){
    const assets: {table:Table;row:Row}[]=await tx.$queryRawUnsafe(
      `SELECT 'LocalAsset' AS "table", to_jsonb(t) || jsonb_build_object('data',t."data"::text) AS "row" FROM "LocalAsset" t WHERE ($1::text IS NULL OR t."id">$1::text) ORDER BY t."id" LIMIT 8`,cursor);
    for(const asset of assets){
      assetBytes+=String(asset.row.data).length;
      rows.push(asset);
      if(rows.length>MAX_SNAPSHOT_ROWS||assetBytes>MAX_SNAPSHOT_BYTES)throw new AppError("REPLICA_TOO_LARGE","La réplica supera el límite de seguridad. No se modificó ningún registro.",413);
    }
    if(assets.length<8)break;
    cursor=String(assets[assets.length-1].row.id);
  }
  const users = await tx.user.findMany({ select: { id:true, email:true } });
  return canonicalize(rows,users);
}

export function canonicalize(rows: {table: Table; row: Row}[], users: {id:string; email:string}[]): Capture {
  const raw = Object.fromEntries(TABLES.map(table => [table, [] as Row[]])) as Snapshot;
  for (const item of rows) raw[item.table].push(item.row);
  const userForward = new Map(users.map(user => [user.id,userKey(user.email)]));
  const userPhysical = new Map([...userForward].map(([id,key]) => [key,id]));
  if (userPhysical.size !== userForward.size) throw new AppError("REPLICA_CONFLICT","Hay correos de usuarios duplicados.",409);
  const forward: Mappings = { User: userForward };
  const physical = Object.fromEntries(TABLES.map(table => [table,new Map()])) as Record<Table,IdMap>;
  for (const table of TABLES) {
    forward[table] = new Map();
    for (const row of raw[table]) {
      if (typeof row.id !== "string") continue;
      // Credit accounts are identified by the canonical customer, not by a
      // separately generated local primary key.
      const identityRow = table === "CustomerCredit" ? { ...row, customerId: forward.Customer.get(String(row.customerId)) ?? row.customerId } : row;
      const id = String(logicalId(table,identityRow));
      if (physical[table].has(id)) throw new AppError("REPLICA_CONFLICT",`Identidad duplicada en ${table}.`,409);
      forward[table].set(row.id,id);
      physical[table].set(id,row.id);
    }
  }
  const snapshot = Object.fromEntries(TABLES.map(table => [table,raw[table].map(row => {
    const translated = translateRefs(table,row,forward,true);
    if (typeof row.id === "string") translated.id = forward[table].get(row.id);
    return translated;
  })])) as Snapshot;
  return { snapshot: ensureSnapshot(snapshot), physical, userPhysical };
}

export function materialize(current: Capture, target: Snapshot) {
  const ids: Mappings = { User: current.userPhysical };
  for (const table of TABLES) {
    ids[table] = new Map();
    for (const row of target[table]) if (typeof row.id === "string") {
      if (logicalId(table,row) !== row.id) throw new AppError("INVALID_REPLICA",`Identidad lógica inválida en ${table}.`);
      ids[table].set(row.id,current.physical[table].get(row.id) ?? row.id);
    }
  }
  const beforeIds: Mappings = { User: current.userPhysical, ...current.physical };
  function physicalRow(table: Table, row: Row, maps: Mappings, strict: boolean) {
    const result = translateRefs(table,row,maps,strict);
    if (typeof row.id === "string") result.id = maps[table].get(row.id) ?? row.id;
    return result;
  }
  const upserts = {} as Snapshot, deletes = {} as Snapshot;
  for (const table of TABLES) {
    const before = new Map(current.snapshot[table].map(row => [keyOf(table,row),row]));
    const after = new Map(target[table].map(row => [keyOf(table,row),row]));
    // Validate all foreign identities even for unchanged records.
    const physicalTarget = target[table].map(row => physicalRow(table,row,ids,true));
    upserts[table] = target[table].flatMap((row,index) => equalRow(table,before.get(keyOf(table,row)),row) ? [] : [physicalTarget[index]]);
    deletes[table] = current.snapshot[table].filter(row => !after.has(keyOf(table,row))).map(row => physicalRow(table,row,beforeIds,false));
  }
  return { upserts,deletes };
}

function upsertSql(table: Table) {
  const fields = metadata[table].fields.map(field => quote(field.name));
  const primary = metadata[table].pk.map(quote);
  const update = fields.filter(field => !primary.includes(field)).map(field => field + "=EXCLUDED." + field);
  return `INSERT INTO ${quote(table)} (${fields.join(",")}) SELECT ${fields.join(",")} FROM jsonb_populate_recordset(NULL::${quote(table)}, $1::jsonb) ON CONFLICT (${primary.join(",")}) ${update.length ? "DO UPDATE SET " + update.join(",") : "DO NOTHING"}`;
}

function* batches(rows:Row[]) {
  let batch:Row[]=[],size=2;
  for(const row of rows){
    const bytes=Buffer.byteLength(JSON.stringify(row))+1;
    if(batch.length&&(size+bytes>3_000_000||batch.length>=2000)){
      yield JSON.stringify(batch);batch=[];size=2;
    }
    batch.push(row);size+=bytes;
  }
  if(batch.length)yield JSON.stringify(batch);
}

export async function applySnapshot(tx: Prisma.TransactionClient, current: Capture, target: Snapshot) {
  ensureSnapshot(target);
  const {upserts,deletes} = materialize(current,target);
  const oldAuditIds=new Set(current.snapshot.AuditLog.map(row=>row.id));
  if (deletes.AuditLog.length || upserts.AuditLog.some(row => oldAuditIds.has(row.id))) {
    throw new AppError("REPLICA_CONFLICT","No se permite modificar o borrar el historial de auditoría mediante sincronización.",409);
  }
  await tx.$executeRawUnsafe("SET CONSTRAINTS ALL DEFERRED");
  await tx.$queryRaw`SELECT set_config('mdl.sync_suppress','1',true)`;
  // The FK checks are deferred, but unique constraints and all normal types
  // remain active. The caller's transaction rolls back on ANY failure.
  for (const table of TABLES) if (upserts[table].length) {
    for(const batch of batches(upserts[table]))await tx.$executeRawUnsafe(upsertSql(table), batch);
  }
  for (const table of [...TABLES].reverse()) if (deletes[table].length) {
    const conditions = metadata[table].pk.map(field => `t.${quote(field)} = d.${quote(field)}`).join(" AND ");
    for(const batch of batches(deletes[table]))await tx.$executeRawUnsafe(`DELETE FROM ${quote(table)} t USING jsonb_populate_recordset(NULL::${quote(table)}, $1::jsonb) d WHERE ${conditions}`, batch);
  }
  // Verify what was actually written (including cascades and triggers) before
  // committing. A silently dropped related record is never acknowledged.
  const observed = await capture(tx);
  if (revision(observed.snapshot) !== revision(target)) throw new AppError("REPLICA_VERIFY", "La verificación final no coincide. Se revirtió la conciliación.",409);
  return observed.snapshot;
}

