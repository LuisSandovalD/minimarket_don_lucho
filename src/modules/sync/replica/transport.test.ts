import { randomBytes } from "node:crypto";
import { describe,it,expect } from "vitest";
import { CHUNK_BYTES, encodeTransfer, decodeTransfer, decodeBlock, manifestSchema, TRANSFER_BODY_BYTES } from "./transport";

describe("Transporte de réplica segmentado",()=>{
  it("transfiere más de 3,5 MB, con bloques acotados y sin pérdida de Unicode",()=>{
    const input={name:"Minimarket — Perú 😃",image:randomBytes(4_000_000).toString("base64")};
    const {manifest,parts}=encodeTransfer(input);
    expect(Buffer.byteLength(JSON.stringify(input))).toBeGreaterThan(3_500_000);
    expect(manifest.chunks).toBeGreaterThan(1);
    for(const [index,part] of parts.entries()){
      expect(part.byteLength).toBeLessThanOrEqual(CHUNK_BYTES);
      expect(Buffer.byteLength(JSON.stringify({action:"write",id:"00000000-0000-4000-8000-000000000000",index,data:part.toString("base64")}))).toBeLessThan(TRANSFER_BODY_BYTES);
      expect(decodeBlock(part.toString("base64"),manifest,index).equals(part)).toBe(true);
    }
    expect(decodeTransfer(manifest,parts)).toEqual(input);
  },30_000);
  it("rechaza entregas truncadas, alteradas, reordenadas y manifiestos inválidos",()=>{
    const {manifest,parts}=encodeTransfer({asset:randomBytes(1_100_000).toString("base64")});
    expect(()=>decodeTransfer(manifest,parts.slice(1))).toThrow(/Faltan bloques/);
    const damaged=parts.map(p=>Buffer.from(p));damaged[0][0]^=1;
    expect(()=>decodeTransfer(manifest,damaged)).toThrow(/integridad/);
    expect(()=>decodeTransfer(manifest,[parts[1],parts[0],...parts.slice(2)])).toThrow();
    expect(()=>decodeBlock(parts[0].toString("base64")+"!",manifest,0)).toThrow();
    expect(()=>manifestSchema.parse({...manifest,chunks:manifest.chunks+1})).toThrow();
    expect(()=>decodeBlock(parts[0].toString("base64"),manifest,-1)).toThrow();
  });
});
