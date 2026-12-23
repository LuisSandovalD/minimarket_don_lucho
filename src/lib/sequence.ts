import { type Prisma } from "@prisma/client";
export async function nextSequence(tx: Prisma.TransactionClient, key: string, prefix: string, length = 6) {
  const seq = await tx.sequence.upsert({ where: { key }, create: { key, value: 1 }, update: { value: { increment: 1 } } });
  const suffix = process.env.MDL_DESKTOP_MODE === "1" && /^[a-f0-9]{12}$/.test(process.env.MDL_SYNC_CODE_NAMESPACE ?? "") ? "-D" + process.env.MDL_SYNC_CODE_NAMESPACE!.toUpperCase() : "";
  return `${prefix}${suffix}-${seq.value.toString().padStart(length, "0")}`;
}
