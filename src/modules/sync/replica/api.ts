import { z } from "zod";
import { requireSyncDevice, requireSyncOwner } from "@/modules/sync/device-auth";
import { nativeCloudSyncRequest, nativeLocalSyncRequest } from "@/lib/sync-request";
import { AppError } from "@/lib/errors";
import { db } from "@/lib/db";
import { ensureSnapshot, LEGACY_SNAPSHOT_BYTES } from "./model";

export const revisionSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const prepareSchema = z.object({deviceId:z.uuid(),revision:revisionSchema,snapshot:z.unknown().optional(),unchanged:z.boolean().optional()}).strict().transform(input=>({...input,snapshot:input.snapshot===undefined?undefined:ensureSnapshot(input.snapshot)}));
export const cloudCommitSchema = z.object({id:z.uuid(),expectedRevision:revisionSchema,merged:z.unknown()}).strict().transform(input=>({...input,merged:ensureSnapshot(input.merged)}));
export const completeSchema = z.object({deviceId:z.uuid(),id:z.uuid(),revision:revisionSchema}).strict();
export const discardSchema = z.object({deviceId:z.uuid(),id:z.uuid()}).strict();

export async function readReplicaBody(request: Request, maxBytes = LEGACY_SNAPSHOT_BYTES + 64_000) {
  const reader = request.body?.getReader();
  if (!reader) throw new AppError("INVALID_REPLICA","Faltan datos de conciliación.");
  const decoder = new TextDecoder();
  let body = "", size = 0;
  while(true) {
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>maxBytes){await reader.cancel();throw new AppError("REPLICA_TOO_LARGE","La conciliación excede el límite permitido.",413);}
    body+=decoder.decode(value,{stream:true});
  }
  body+=decoder.decode();
  try { return JSON.parse(body) as unknown; } catch { throw new AppError("INVALID_REPLICA","JSON de conciliación inválido."); }
}

export async function authorizeCloudReplica(request: Request) {
  if (!nativeCloudSyncRequest(request)) throw new AppError("DEVICE_UNAUTHORIZED","Solicitud de réplica no autorizada.",403);
  const device = await requireSyncDevice(request);
  const owner = await requireSyncOwner(device.userId);
  if (!owner.permissions.includes("sync.replica.manage") || device.platform !== "WINDOWS" || device.deviceType !== "DESKTOP") throw new AppError("FORBIDDEN","El dispositivo no tiene autorización para conciliar los datos comerciales.",403);
  return device;
}
export async function authorizeLocalReplica(request: Request, deviceId: string) {
  if (!nativeLocalSyncRequest(request)) throw new AppError("DESKTOP_DENIED","Acceso no autorizado.",403);
  const device = await db.syncDevice.findUnique({where:{id:deviceId}});
  if (!device || device.status !== "AUTHORIZED" || device.revokedAt) throw new AppError("DEVICE_UNAUTHORIZED","El escritorio aún no está vinculado.",403);
}
