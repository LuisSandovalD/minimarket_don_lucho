import { createHash } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { MAX_SNAPSHOT_BYTES } from "./model";

export const CHUNK_BYTES = 512 * 1024;
export const MAX_WIRE_BYTES = 97 * 1024 * 1024;
export const MAX_RAW_BYTES = MAX_SNAPSHOT_BYTES + 64_000;
export const TRANSFER_BODY_BYTES = 750_000;
const MAX_CHUNKS = Math.ceil(MAX_WIRE_BYTES / CHUNK_BYTES);
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export const manifestSchema = z.object({
  size:z.number().int().min(1).max(MAX_WIRE_BYTES),
  hash:z.string().regex(/^[a-f0-9]{64}$/),
  chunks:z.number().int().min(1).max(MAX_CHUNKS),
}).strict().refine(v=>v.chunks===Math.ceil(v.size/CHUNK_BYTES),"Número de bloques inválido.");
export type Manifest = z.infer<typeof manifestSchema>;

export function blockSize(manifest: Manifest, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= manifest.chunks)
    throw new AppError("INVALID_TRANSFER","Índice de bloque inválido.");
  return Math.min(CHUNK_BYTES,manifest.size-index*CHUNK_BYTES);
}
export function encodeTransfer(value: unknown) {
  const raw=Buffer.from(JSON.stringify(value),"utf8");
  if(raw.byteLength>MAX_RAW_BYTES)throw new AppError("REPLICA_TOO_LARGE","La réplica supera el límite de seguridad. No se modificó ningún registro.",413);
  const packed=gzipSync(raw);
  const manifest=manifestSchema.parse({size:packed.length,hash:sha(packed),chunks:Math.ceil(packed.length/CHUNK_BYTES)});
  return {manifest,parts:Array.from({length:manifest.chunks},(_,index)=>packed.subarray(index*CHUNK_BYTES,(index+1)*CHUNK_BYTES))};
}
export function decodeBlock(value: string, manifest: Manifest,index:number) {
  // Buffer.from accepts malformed/partial base64; require a canonical encoding.
  const data=Buffer.from(value,"base64");
  if(data.length!==blockSize(manifest,index)||data.toString("base64")!==value)
    throw new AppError("INVALID_TRANSFER","Bloque incompleto o inválido.");
  return data;
}
export function decodeTransfer(manifest: Manifest, parts: Uint8Array[]) {
  if(parts.length!==manifest.chunks||parts.some((part,index)=>part.length!==blockSize(manifest,index)))
    throw new AppError("TRANSFER_INCOMPLETE","Faltan bloques de la réplica. Se reintentará sin modificar registros.",409);
  const packed=Buffer.concat(parts,manifest.size);
  if(sha(packed)!==manifest.hash)throw new AppError("INVALID_TRANSFER","La comprobación de integridad de los bloques falló.",409);
  try {
    return JSON.parse(gunzipSync(packed,{maxOutputLength:MAX_RAW_BYTES}).toString("utf8")) as unknown;
  } catch { throw new AppError("INVALID_TRANSFER","La réplica comprimida no es válida o supera el límite de seguridad."); }
}
