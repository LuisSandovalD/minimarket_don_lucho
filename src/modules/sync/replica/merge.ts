import { AppError } from "@/lib/errors";
import { TABLES, type Row, type Snapshot, type Table, equalRow, keyOf, validateUnique, checkSize } from "./model";

const balanceTables = new Set<Table>(["Product", "ProductBatch", "CustomerCredit", "CashSession"]);
const appendOnly = new Set<Table>(["AuditLog", "CashMovement"]);
const settingsDefaults: Record<string,unknown> = {
  businessName:"MINIMARKET DON LUCHO",ruc:null,address:null,phone:null,logoUrl:null,logoPublicId:null,
  currency:"PEN",skuPrefix:"DL",salePrefix:"V",taxRate:"18.00",defaultMinimumStock:"5.0000",
  expirationAlertDays:30,ticketWidth:80,requireDigitalReference:false,
};
// At first link, the default settings in an independently seeded installation
// must not prevent uploading products to an already configured web business.
function initialSettings(left: Row, right: Row) {
  const result={...right};
  for (const [field,defaultValue] of Object.entries(settingsDefaults)) {
    const local=left[field], cloud=right[field];
    if(local===cloud)continue;
    if(local===defaultValue)continue;
    if(cloud===defaultValue){result[field]=local;continue;}
    throw new AppError("REPLICA_CONFLICT", "La configuración comercial fue modificada de forma diferente en web y escritorio ("+field+"). No se sobrescribió.",409);
  }
  return result;
}

function indexed(table: Table, rows: Row[]) {
  return new Map(rows.map(row => [keyOf(table,row), row]));
}

function changedAggregates(table: Table, field: string, base: Snapshot | null, next: Snapshot) {
  const prior = indexed(table, base?.[table] ?? []);
  const current = indexed(table, next[table]);
  const changed = new Set<string>();
  for (const key of new Set([...prior.keys(), ...current.keys()])) {
    const a = prior.get(key), b = current.get(key);
    if (!equalRow(table,a,b)) {
      if (a?.[field]) changed.add(String(a[field]));
      if (b?.[field]) changed.add(String(b[field]));
    }
  }
  return changed;
}

/** Three-way merge: distinct records combine; concurrent changes to the same
 * stock or credit balance stop the exchange. Cash movements are immutable
 * ledger entries, so independent inserts can be combined by ID. */
export function mergeSnapshots(base: Snapshot | null, local: Snapshot, cloud: Snapshot): Snapshot {
  const result = {} as Snapshot;
  const conflicts: string[] = [];
  for (const [table, field] of [
    ["InventoryMovement","productId"], ["CreditMovement","creditId"],
  ] as const) {
    const l = changedAggregates(table,field,base,local);
    const r = changedAggregates(table,field,base,cloud);
    // Only genuinely divergent movements conflict on an initial reconciliation.
    // An existing shared history copied to both databases is not a second sale.
    if (!base) {
      const li=indexed(table,local[table]),ri=indexed(table,cloud[table]);
      const localOnly=new Set(local[table].filter(row=>!equalRow(table,row,ri.get(keyOf(table,row)))).map(row=>String(row[field])));
      const cloudOnly=new Set(cloud[table].filter(row=>!equalRow(table,row,li.get(keyOf(table,row)))).map(row=>String(row[field])));
      if([...localOnly].some(key=>cloudOnly.has(key))) conflicts.push(table+": historial inicial divergente");
    } else {
      const cloudIndex = indexed(table,cloud[table]);
      const same = local[table].length === cloud[table].length &&
        local[table].every(row => equalRow(table,row,cloudIndex.get(keyOf(table,row))));
      if (!same && [...l].some(key => r.has(key))) conflicts.push(table + ": movimientos concurrentes en el mismo saldo");
    }
  }
  for (const table of TABLES) {
    const b = indexed(table,base?.[table] ?? []), l = indexed(table,local[table]), r = indexed(table,cloud[table]);
    result[table] = [];
    for (const key of new Set([...b.keys(), ...l.keys(), ...r.keys()])) {
      const old = b.get(key), left = l.get(key), right = r.get(key);
      let resolved: Row | undefined;
      if (table === "Sequence") {
        const values = [old,left,right].filter((row): row is Row => Boolean(row));
        resolved = values.reduce<Row | undefined>((best,row) => !best || BigInt(String(row.value)) > BigInt(String(best.value)) ? row : best,undefined);
      } else if (!base) {
        // First exchange uses union, never interprets absence as deletion.
        if(table==="BusinessSettings" && left && right) resolved=initialSettings(left,right);
        else {
          if (left && right && !equalRow(table,left,right)) conflicts.push(table + " " + key);
          resolved = right ?? left;
        }
      } else if (appendOnly.has(table) && old && (!equalRow(table,old,left) || !equalRow(table,old,right))) {
        conflicts.push(table + ": historial modificado");
      } else if (equalRow(table,old,left)) resolved = right;
      else if (equalRow(table,old,right)) resolved = left;
      else if (equalRow(table,left,right) && !balanceTables.has(table)) resolved = right;
      else conflicts.push(table + " " + key);
      if (resolved) result[table].push(resolved);
    }
  }
  // CashSession has no running balance: while open, totals are calculated
  // from the signed ledger entries. The three-way union above preserves each
  // distinct movement exactly once. A closed session, however, records a
  // counted/expected amount and must never acquire uncounted movements.
  const movementsBySession = (snapshot: Snapshot | null) => {
    const sessions = new Map<string, Map<string, Row>>();
    for (const movement of snapshot?.CashMovement ?? []) {
      const id = String(movement.cashSessionId);
      if (!sessions.has(id)) sessions.set(id, new Map());
      sessions.get(id)!.set(keyOf("CashMovement", movement), movement);
    }
    return sessions;
  };
  const histories = [base, local, cloud, result].map(movementsBySession);
  const sessionIndexes = [base, local, cloud].map(snapshot => indexed("CashSession", snapshot?.CashSession ?? []));
  for (const session of result.CashSession.filter(row => row.status === "CLOSED")) {
    const id = String(session.id), key = keyOf("CashSession", session);
    const mergedHistory = histories[3].get(id) ?? new Map<string, Row>();
    const matchesHistory = (index: number) => {
      const history = histories[index].get(id) ?? new Map<string, Row>();
      return history.size === mergedHistory.size && [...history].every(([k, row]) => equalRow("CashMovement", row, mergedHistory.get(k)));
    };
    // On first link, and on later exchanges, the merged history must match
    // the ledger of a node that actually recorded the selected close.
    const old = sessionIndexes[0].get(key);
    const valid = old?.status === "CLOSED"
      ? matchesHistory(0)
      : [1, 2].filter(index => equalRow("CashSession", sessionIndexes[index].get(key), session)).every(matchesHistory);
    if (!valid) conflicts.push("CashSession: cierre de caja concurrente con movimientos");
  }
  if (conflicts.length) throw new AppError("REPLICA_CONFLICT", `Hay ${conflicts.length} conflictos de sincronización. Revisa: ${conflicts.slice(0,5).join("; ")}. Se conservaron ambos registros.`, 409, { count: conflicts.length });
  validateUnique(result);
  checkSize(result);
  return result;
}
