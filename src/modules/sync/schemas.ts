import { z } from "zod";
import { saleSchema } from "@/modules/sales/schemas";

export const SYNC_PROTOCOL_VERSION = 1;
export const MAX_SYNC_BATCH = 50;
export const MAX_PULL_BATCH = 200;

export const deviceMetadataSchema = z.object({
  installationId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  platform: z.enum(["WINDOWS", "WEB", "ANDROID", "IOS", "IPADOS", "UNKNOWN"]),
  deviceType: z.enum(["DESKTOP", "LAPTOP", "PHONE", "TABLET", "BROWSER", "UNKNOWN"]),
  appVersion: z.string().trim().min(1).max(40),
  protocolVersion: z.literal(SYNC_PROTOCOL_VERSION),
});

export const linkDeviceSchema = deviceMetadataSchema.extend({
  pairingCode: z.string().regex(/^\d{8}$/),
  ownerEmail: z.email().trim().toLowerCase(),
});

export const syncOperationSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("SALE_CREATE"),
    operationId: z.string().uuid(),
    entityId: z.string().min(1).max(100),
    createdAt: z.iso.datetime(),
    payload: saleSchema,
  }).refine(value => value.payload.idempotencyKey === value.operationId, { message: "La venta debe usar operationId como clave de idempotencia.", path: ["payload", "idempotencyKey"] }),
]);

export const pushBatchSchema = z.object({
  protocolVersion: z.literal(SYNC_PROTOCOL_VERSION),
  operations: z.array(syncOperationSchema).min(1).max(MAX_SYNC_BATCH),
});

export const cursorSchema = z.string().regex(/^\d+$/).transform(BigInt);

export type SyncOperationInput = z.infer<typeof syncOperationSchema>;
