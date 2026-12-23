import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { transact as standardTransact } from "@/lib/transaction";
import { AppError } from "@/lib/errors";
import { capture, applySnapshot, materialize } from "./database";
import { mergeSnapshots } from "./merge";
import { ensureSnapshot, revision, digest, type Snapshot, TABLES, keyOf, equalRow } from "./model";

const transact = <T>(work:(tx:Prisma.TransactionClient)=>Promise<T>) => standardTransact(work,undefined,45000);

type Pending = { id: string; expectedRevision: string; observed: Snapshot; merged: Snapshot; revision: string };
const STATE_ID = "business-v2";
const asJson = (value: unknown) => value as Prisma.InputJsonValue;
function pendingFrom(value: Prisma.JsonValue): Pending { return value as unknown as Pending; }

function replicaError(error: unknown): never {
  if (error instanceof AppError) throw error;
  if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002","P2003","P2010","P2034"].includes(error.code)) {
    // Do not expose raw database errors (which can contain confidential data).
    throw new AppError("REPLICA_CONFLICT","No se pudo aplicar la conciliación por una restricción de identidad, código, relación o escritura concurrente. No se confirmó ni se borró ningún dato.",409);
  }
  throw error;
}

export async function cloudSnapshot(knownRevision?: string) {
  return transact(async tx => {
    const { snapshot } = await capture(tx);
    const hash=revision(snapshot);
    return hash===knownRevision ? {revision:hash,unchanged:true as const} : {snapshot,revision:hash};
  });
}

export async function commitCloud(deviceId: string, input: { id: string; expectedRevision: string; merged: Snapshot }) {
  const target = ensureSnapshot(input.merged);
  const requestHash = digest(input);
  const targetRevision = revision(target);
  try {
    return await transact(async tx => {
      const existing = await tx.businessReplicaReceipt.findUnique({ where:{id:input.id} });
      if (existing) {
        if (existing.deviceId !== deviceId || existing.requestHash !== requestHash) throw new AppError("REPLICA_RECEIPT","Identificador de conciliación ya utilizado.",409);
        return { id: input.id, revision: existing.revision };
      }
      const current = await capture(tx);
      if (revision(current.snapshot) !== input.expectedRevision) throw new AppError("REPLICA_STALE","La nube cambió durante la conciliación; se volverá a comparar.",409);
      if (targetRevision !== input.expectedRevision) await applySnapshot(tx,current,target);
      await tx.businessReplicaReceipt.create({ data:{id:input.id,deviceId,requestHash,revision:targetRevision} });
      await tx.syncDevice.update({ where:{id:deviceId}, data:{lastSyncAt:new Date()} });
      return {id:input.id,revision:targetRevision};
    });
  } catch (error) { return replicaError(error); }
}

export async function localPrepare(deviceId: string, remote: { snapshot?: Snapshot; revision: string }) {
  try {
    return await transact(async tx => {
      const state = await tx.businessReplicaState.findUnique({where:{id:STATE_ID}});
      if (state && state.deviceId !== deviceId) throw new AppError("REPLICA_DEVICE_CHANGED","La copia local ya tiene un historial de conciliación asociado a otro dispositivo. No se iniciará una reconciliación destructiva.",409);
      if (state?.pending) {
        const pending = pendingFrom(state.pending);
        return {id:pending.id,expectedRevision:pending.expectedRevision,merged:pending.merged};
      }
      const current = await capture(tx);
      const cloud = remote.snapshot ? ensureSnapshot(remote.snapshot) : current.snapshot;
      if (revision(cloud) !== remote.revision) throw new AppError("REPLICA_STALE","Los datos locales cambiaron mientras se comprobaba la nube. Se volverá a comparar.",409);
      const base = state?.base ? ensureSnapshot(state.base) : null;
      if (revision(current.snapshot) === remote.revision) {
        await tx.businessReplicaState.upsert({where:{id:STATE_ID},create:{id:STATE_ID,deviceId,base:asJson(cloud),lastSyncAt:new Date()},update:{base:asJson(cloud),lastSyncAt:new Date(),lastError:null,conflictCount:0}});
        return {alreadyConsistent:true as const};
      }
      const merged = mergeSnapshots(base,current.snapshot,cloud);
      // Validate foreign identities in the local database before touching cloud.
      materialize(current,merged);
      const pending: Pending = {id:randomUUID(),expectedRevision:remote.revision,observed:current.snapshot,merged,revision:revision(merged)};
      await tx.businessReplicaState.upsert({where:{id:STATE_ID},create:{id:STATE_ID,deviceId,pending:asJson(pending)},update:{pending:asJson(pending),lastError:null,conflictCount:0}});
      return {id:pending.id,expectedRevision:pending.expectedRevision,merged:pending.merged};
    });
  } catch(error) {
    if (error instanceof AppError && error.status === 409) {
      await db.businessReplicaState.upsert({where:{id:STATE_ID},create:{id:STATE_ID,deviceId,lastError:error.message,conflictCount:1},update:{lastError:error.message,conflictCount:1}}).catch(()=>{});
    }
    return replicaError(error);
  }
}

export async function localPending(deviceId: string) {
  const state = await db.businessReplicaState.findUnique({where:{id:STATE_ID}});
  if (state && state.deviceId !== deviceId) throw new AppError("REPLICA_DEVICE_CHANGED","La copia local pertenece a otro dispositivo.",409);
  if (!state?.pending) return null;
  const p = pendingFrom(state.pending);
  return {id:p.id,expectedRevision:p.expectedRevision,merged:p.merged};
}

export async function localComplete(deviceId: string, input: { id: string; revision: string }) {
  try {
    return await transact(async tx => {
      const state = await tx.businessReplicaState.findUnique({where:{id:STATE_ID}});
      if (!state || state.deviceId !== deviceId || !state.pending) throw new AppError("REPLICA_RECEIPT","No hay conciliación pendiente para este dispositivo.",409);
      const pending = pendingFrom(state.pending);
      if (pending.id !== input.id || pending.revision !== input.revision) throw new AppError("REPLICA_RECEIPT","La confirmación de la nube no coincide con la conciliación local.",409);
      const current = await capture(tx);
      // Local writes that happened while the network request was running must
      // not be overwritten. Rebase them onto the committed common snapshot.
      const merged = mergeSnapshots(pending.observed,current.snapshot,pending.merged);
      const changed = revision(merged) !== revision(current.snapshot);
      const final = changed ? await applySnapshot(tx,current,merged) : current.snapshot;
      const synced = revision(final) === pending.revision;
      await tx.businessReplicaState.update({where:{id:STATE_ID},data:{base:asJson(pending.merged),pending:Prisma.DbNull,lastSyncAt:new Date(),lastError:null,conflictCount:0}});
      return {synced,changed,revision:revision(final),count:TABLES.reduce((sum,table)=>sum+final[table].length,0)};
    });
  } catch (error) {
    if (error instanceof AppError && error.status === 409) await db.businessReplicaState.updateMany({where:{id:STATE_ID,deviceId},data:{lastError:error.message,conflictCount:1}}).catch(()=>{});
    return replicaError(error);
  }
}

// Only after the cloud explicitly returns REPLICA_STALE (a transaction that
// did not commit). Timeouts keep the durable pending receipt for retry.
export async function discardStale(deviceId: string, id: string) {
  return transact(async tx => {
    const state = await tx.businessReplicaState.findUnique({where:{id:STATE_ID}});
    if (state?.deviceId === deviceId && state.pending && pendingFrom(state.pending).id === id) {
      await tx.businessReplicaState.update({where:{id:STATE_ID},data:{pending:Prisma.DbNull}});
    }
  });
}
export async function localReplicaStatus() {
  return transact(async tx => {
    const state = await tx.businessReplicaState.findUnique({where:{id:STATE_ID}});
    const current = (await capture(tx)).snapshot;
    const base = state?.base ? ensureSnapshot(state.base) : null;
    let pending = 0;
    // No old log counts: count actual changed material business records.
    for (const table of TABLES) {
      const before = new Map((base?.[table] ?? []).map(row=>[keyOf(table,row),row]));
      const after = new Map(current[table].map(row=>[keyOf(table,row),row]));
      for (const key of new Set([...before.keys(),...after.keys()])) if (!equalRow(table,before.get(key),after.get(key))) pending++;
    }
    return { revision:revision(current), pendingUpload:pending, pendingApply:0, conflicts:state?.conflictCount??0, lastSync:state?.lastSyncAt?.toISOString()??null, lastError:state?.lastError??null, exchangePending:Boolean(state?.pending) };
  });
}
