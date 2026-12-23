import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { AppError } from "./errors";
type TransactionContext = { deviceId?: string; operationId?: string; userId?: string; suppressSync?: boolean };

export async function transact<T>(work: (tx: Prisma.TransactionClient) => Promise<T>, context?: TransactionContext, timeout = 20000) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await db.$transaction(async tx => {
        if (context) {
          await tx.$queryRaw`SELECT
            set_config('mdl.device_id', ${context.deviceId ?? ""}, true),
            set_config('mdl.operation_id', ${context.operationId ?? ""}, true),
            set_config('mdl.user_id', ${context.userId ?? ""}, true),
            set_config('mdl.sync_suppress', ${context.suppressSync ? "1" : "0"}, true)`;
        }
        return work(tx);
      }, { isolationLevel: "Serializable", timeout });
    }
    catch (error) { if (!(error instanceof Prisma.PrismaClientKnownRequestError) || !["P2034", "P2002"].includes(error.code) || attempt === 3) throw error; }
  }
  throw new AppError("CONFLICT", "Operación concurrente. Intenta nuevamente.", 409);
}
export async function once(tx: Prisma.TransactionClient, key: string, userId: string, kind: string, payload: unknown, work: () => Promise<{ id: string }>) {
  const fingerprint = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  const old = await tx.operation.findUnique({ where: { key } });
  if (old) {
    if (old.userId !== userId || old.kind !== kind || old.fingerprint !== fingerprint) throw new AppError("IDEMPOTENCY_CONFLICT", "La solicitud no coincide con la operación original.", 409);
    return old.result as { id: string };
  }
  const result = await work();
  await tx.operation.create({ data: { key, userId, kind, fingerprint, result } });
  return result;
}
