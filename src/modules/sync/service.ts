import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { createSaleAs } from "@/modules/sales/service";
import { createDeviceToken, createPairingCode, hashDeviceToken, hashPairingCode } from "./crypto";
import { MAX_PULL_BATCH, type SyncOperationInput } from "./schemas";
import { requireSyncOwner, syncActor } from "./device-auth";

const DEVICE_CREDENTIAL_DAYS = 90;

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, stableValue(item)]));
  return value;
}

export function operationHash(operation: SyncOperationInput) {
  return createHash("sha256").update(JSON.stringify(stableValue(operation))).digest("hex");
}

function credentialExpiry() {
  return new Date(Date.now() + DEVICE_CREDENTIAL_DAYS * 86_400_000);
}

export async function createPairing(createdById: string) {
  const code = createPairingCode();
  const expiresAt = new Date(Date.now() + 10 * 60_000);
  await db.syncPairingCode.create({ data: { codeHash: hashPairingCode(code), createdById, expiresAt } });
  return { code, expiresAt };
}

export async function linkDevice(input: { pairingCode: string; ownerEmail: string; installationId: string; name: string; platform: "WINDOWS" | "WEB" | "ANDROID" | "IOS" | "IPADOS" | "UNKNOWN"; deviceType: "DESKTOP" | "LAPTOP" | "PHONE" | "TABLET" | "BROWSER" | "UNKNOWN"; appVersion: string; protocolVersion: 1 }) {
  const token = createDeviceToken();
  const now = new Date();
  return db.$transaction(async tx => {
    const pairing = await tx.syncPairingCode.findUnique({ where: { codeHash: hashPairingCode(input.pairingCode) } });
    if (!pairing || pairing.usedAt || pairing.expiresAt <= now) throw new AppError("PAIRING_CODE_INVALID", "El código de vinculación es inválido o venció.", 401);
    const owner = await requireSyncOwner(pairing.createdById, tx);
    if (owner.email !== input.ownerEmail.trim().toLowerCase()) throw new AppError("OWNER_MISMATCH", "Genera el código en la web con el mismo correo del administrador inicial del escritorio.", 403);
    const existing = await tx.syncDevice.findUnique({ where: { installationId: input.installationId } });
    if (existing?.userId && existing.userId !== owner.id) throw new AppError("DEVICE_OWNER_MISMATCH", "Esta instalación pertenece a otra cuenta. Contacta con el administrador.", 403);
    const claimed = await tx.syncPairingCode.updateMany({ where: { id: pairing.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (claimed.count !== 1) throw new AppError("PAIRING_CODE_USED", "El código de vinculación ya fue utilizado.", 409);
    const device = await tx.syncDevice.upsert({
      where: { installationId: input.installationId },
      create: { installationId: input.installationId, name: input.name, platform: input.platform, deviceType: input.deviceType, appVersion: input.appVersion, protocolVersion: input.protocolVersion, userId: pairing.createdById, status: "AUTHORIZED", authorizedAt: now, lastSeenAt: now },
      update: { name: input.name, platform: input.platform, deviceType: input.deviceType, appVersion: input.appVersion, protocolVersion: input.protocolVersion, userId: pairing.createdById, status: "AUTHORIZED", authorizedAt: now, revokedAt: null, lastSeenAt: now },
    });
    await tx.syncPairingCode.update({ where: { id: pairing.id }, data: { deviceId: device.id } });
    await tx.syncDeviceCredential.updateMany({ where: { deviceId: device.id, revokedAt: null }, data: { revokedAt: now } });
    const expiresAt = credentialExpiry();
    await tx.syncDeviceCredential.create({ data: { deviceId: device.id, tokenHash: hashDeviceToken(token), expiresAt } });
    await tx.syncCursor.upsert({ where: { deviceId: device.id }, create: { deviceId: device.id }, update: {} });
    return { deviceId: device.id, token, expiresAt, ownerEmail: owner.email };
  }, { isolationLevel: "Serializable" });
}

export async function renewDeviceCredential(deviceId: string) {
  const token = createDeviceToken();
  const now = new Date();
  const expiresAt = credentialExpiry();
  await db.$transaction([
    db.syncDeviceCredential.updateMany({ where: { deviceId, revokedAt: null }, data: { revokedAt: now } }),
    db.syncDeviceCredential.create({ data: { deviceId, tokenHash: hashDeviceToken(token), expiresAt } }),
  ]);
  return { token, expiresAt };
}

async function mappedId(deviceId: string, entityType: string, id: string) {
  const mapping = await db.syncIdentityMap.findUnique({ where: { deviceId_entityType_legacyId: { deviceId, entityType, legacyId: id } } });
  return mapping?.globalId ?? id;
}

async function applySale(deviceId: string, operation: Extract<SyncOperationInput, { kind: "SALE_CREATE" }>, requestHash: string) {
  const device = await db.syncDevice.findUniqueOrThrow({ where: { id: deviceId } });
  const actor = await syncActor(device.userId);
  if (!actor.permissions.includes("sales.create")) throw new AppError("FORBIDDEN", "El usuario no puede registrar ventas.", 403);
  const customerId = await mappedId(deviceId, "Customer", operation.payload.customerId);
  const items = await Promise.all(operation.payload.items.map(async item => ({ ...item, productId: await mappedId(deviceId, "Product", item.productId) })));
  const sale = await createSaleAs({ ...operation.payload, customerId, items }, actor, { deviceId, operationId: operation.operationId, requestHash });
  return { id: sale.id, code: sale.code };
}

export async function applySyncOperation(deviceId: string, operation: SyncOperationInput) {
  const requestHash = operationHash(operation);
  const previous = await db.syncOperation.findUnique({ where: { operationId: operation.operationId } });
  if (previous) {
    if (previous.deviceId !== deviceId || previous.requestHash !== requestHash) throw new AppError("IDEMPOTENCY_CONFLICT", "La operación ya existe con otro contenido.", 409);
    return { operationId: operation.operationId, status: "ACKNOWLEDGED" as const, result: previous.result };
  }
  try {
    const result = await applySale(deviceId, operation, requestHash);
    await db.syncDevice.update({ where: { id: deviceId }, data: { lastSyncAt: new Date() } });
    return { operationId: operation.operationId, status: "ACKNOWLEDGED" as const, result };
  } catch (error) {
    if (!(error instanceof AppError) || ![409, 422].includes(error.status)) throw error;
    const conflict = await db.syncConflict.create({ data: { operationId: operation.operationId, deviceId, entityType: "Sale", entityId: operation.entityId, localPayload: operation as unknown as Prisma.InputJsonValue, reason: error.code } });
    return { operationId: operation.operationId, status: "CONFLICT" as const, conflictId: conflict.id, code: error.code, message: error.message };
  }
}

export async function pullChanges(deviceId: string, after: bigint, limit = MAX_PULL_BATCH) {
  const changes = await db.syncChange.findMany({ where: { sequence: { gt: after } }, orderBy: { sequence: "asc" }, take: Math.min(limit, MAX_PULL_BATCH) });
  const nextCursor = changes.at(-1)?.sequence ?? after;
  const hasMore = Boolean(await db.syncChange.findFirst({ where: { sequence: { gt: nextCursor } }, select: { sequence: true } }));
  await db.syncDevice.update({ where: { id: deviceId }, data: { lastSyncAt: new Date() } });
  return {
    changes: changes.map(change => ({ ...change, sequence: change.sequence.toString() })),
    nextCursor: nextCursor.toString(),
    hasMore,
  };
}

export async function acknowledgeCursor(deviceId: string, cursor: bigint) {
  const latest = await db.syncChange.findFirst({ orderBy: { sequence: "desc" }, select: { sequence: true } });
  if (cursor > (latest?.sequence ?? 0n)) throw new AppError("INVALID_CURSOR", "El cursor no existe en el servidor.", 400);
  await db.syncCursor.upsert({
    where: { deviceId },
    create: { deviceId, lastPulledSequence: cursor },
    update: { lastPulledSequence: { set: cursor } },
  });
}

export async function syncStatus(deviceId: string) {
  const [device, cursor, pending, acknowledged, failed, conflicts, latest] = await Promise.all([
    db.syncDevice.findUniqueOrThrow({ where: { id: deviceId } }),
    db.syncCursor.findUnique({ where: { deviceId } }),
    db.syncOutboxEvent.count({ where: { deviceId, status: { in: ["PENDING", "PROCESSING"] } } }),
    db.syncOutboxEvent.count({ where: { deviceId, status: "ACKNOWLEDGED" } }),
    db.syncOutboxEvent.count({ where: { deviceId, status: "FAILED" } }),
    db.syncConflict.count({ where: { deviceId, status: "OPEN" } }),
    db.syncChange.findFirst({ orderBy: { sequence: "desc" }, select: { sequence: true } }),
  ]);
  return { device, cursor: (cursor?.lastPulledSequence ?? 0n).toString(), serverCursor: (latest?.sequence ?? 0n).toString(), pending, acknowledged, failed, conflicts };
}

export async function bootstrapPage(resource: string, after: string, limit: number) {
  const take = Math.min(Math.max(limit, 1), 200);
  const idFilter = after ? { gt: after } : undefined;
  if (resource === "products") {
    const items = await db.product.findMany({ where: { id: idFilter }, orderBy: { id: "asc" }, take, include: { barcodes: true, unitOfMeasure: true } });
    return { items, next: items.length === take ? items.at(-1)?.id ?? null : null };
  }
  if (resource === "customers") {
    const items = await db.customer.findMany({ where: { id: idFilter }, orderBy: { id: "asc" }, take });
    return { items, next: items.length === take ? items.at(-1)?.id ?? null : null };
  }
  if (resource === "settings") {
    return { items: [await db.businessSettings.findUniqueOrThrow({ where: { id: "singleton" } })], next: null };
  }
  throw new AppError("INVALID_RESOURCE", "Recurso de descarga inicial no admitido.", 400);
}
