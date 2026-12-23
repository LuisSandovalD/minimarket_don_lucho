import { AppError } from "@/lib/errors";
import { TABLES, type Row, type Snapshot, type Table, equalRow, keyOf, validateUnique, checkSize } from "./model";

const balanceTables = new Set<Table>(["Product", "ProductBatch", "CustomerCredit", "CashSession"]);
const appendOnly = new Set<Table>(["AuditLog"]);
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
 * balance or record stop the entire exchange. No last-writer-wins stock rule. */
export function mergeSnapshots(base: Snapshot | null, local: Snapshot, cloud: Snapshot): Snapshot {
  const result = {} as Snapshot;
  const conflicts: string[] = [];
  for (const [table, field] of [
    ["InventoryMovement","productId"], ["CreditMovement","creditId"], ["CashMovement","cashSessionId"],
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
  if (base) {
    const previous=indexed("CashSession",base.CashSession);
    const closing=(snapshot:Snapshot)=>new Set(snapshot.CashSession.filter(row=>{
      const old=previous.get(keyOf("CashSession",row));
      return old?.status==="OPEN" && row.status!=="OPEN";
    }).map(row=>String(row.id)));
    const l=changedAggregates("CashMovement","cashSessionId",base,local),r=changedAggregates("CashMovement","cashSessionId",base,cloud);
    if([...closing(local)].some(id=>r.has(id))||[...closing(cloud)].some(id=>l.has(id))) conflicts.push("CashSession: cierre de caja concurrente con movimientos");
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
  if (conflicts.length) throw new AppError("REPLICA_CONFLICT", `Hay ${conflicts.length} conflictos de sincronización. Revisa: ${conflicts.slice(0,5).join("; ")}. Se conservaron ambos registros.`, 409, { count: conflicts.length });
  validateUnique(result);
  checkSize(result);
  return result;
}
