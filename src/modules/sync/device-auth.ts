import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { bearerToken, hashDeviceToken } from "./crypto";
import { SYNC_PROTOCOL_VERSION } from "./schemas";

export async function syncActor(userId: string | null, client: Pick<typeof db, "user"> = db) {
  if (!userId) throw new AppError("DEVICE_WITHOUT_USER", "El dispositivo no tiene un usuario asociado.", 403);
  const user = await client.user.findUnique({
    where: { id: userId },
    include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
  });
  if (!user || !user.active || user.deletedAt) throw new AppError("USER_REVOKED", "El usuario del dispositivo ya no está autorizado.", 403);
  const roles = user.roles.filter(({ role }) => role.active);
  return { id: user.id, email: user.email.toLowerCase(), permissions: [...new Set(roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.key)))] };
}

export async function requireSyncOwner(userId: string | null, client: Pick<typeof db, "user"> = db) {
  const owner = await syncActor(userId, client);
  if (!owner.permissions.includes("sync.devices.manage") || !owner.permissions.includes("sync.view")) {
    throw new AppError("DEVICE_OWNER_FORBIDDEN", "El administrador vinculado ya no tiene permiso de sincronización.", 403);
  }
  return owner;
}

export async function requireSyncDevice(request: Request) {
  const token = bearerToken(request);
  if (!token) throw new AppError("DEVICE_UNAUTHORIZED", "Credencial de dispositivo ausente o inválida.", 401);
  const now = new Date();
  const credential = await db.syncDeviceCredential.findUnique({
    where: { tokenHash: hashDeviceToken(token) },
    include: { device: true },
  });
  if (!credential || credential.revokedAt || credential.expiresAt <= now || credential.device.status !== "AUTHORIZED" || credential.device.revokedAt) {
    throw new AppError("DEVICE_UNAUTHORIZED", "El dispositivo no está autorizado o su credencial venció. Vincúlalo nuevamente.", 401);
  }
  if (credential.device.protocolVersion !== SYNC_PROTOCOL_VERSION) throw new AppError("PROTOCOL_VERSION", "Actualiza la aplicación antes de sincronizar.", 426);
  const owner = await requireSyncOwner(credential.device.userId);
  await db.$transaction([
    db.syncDeviceCredential.update({ where: { id: credential.id }, data: { lastUsedAt: now } }),
    db.syncDevice.update({ where: { id: credential.deviceId }, data: { lastSeenAt: now } }),
  ]);
  return { ...credential.device, ownerEmail: owner.email };
}
