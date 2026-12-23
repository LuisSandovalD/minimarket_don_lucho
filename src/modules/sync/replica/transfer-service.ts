import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { transact as standardTransact } from "@/lib/transaction";
import { AppError } from "@/lib/errors";
import { cloudCommitSchema, revisionSchema } from "./api";
import { cloudSnapshot, commitCloud } from "./service";
import { CHUNK_BYTES, manifestSchema, encodeTransfer, decodeBlock, decodeTransfer, type Manifest } from "./transport";

const transact = <T>(work:(tx:Prisma.TransactionClient)=>Promise<T>) => standardTransact(work,undefined,45000);

const ttl=30*60*1000;
type Direction="DOWNLOAD"|"UPLOAD";
const blockIndex=z.number().int().min(0);
export const transferSchema=z.discriminatedUnion("action",[
  z.object({action:z.literal("download"),revision:revisionSchema.optional()}).strict(),
  z.object({action:z.literal("read"),id:z.uuid(),index:blockIndex}).strict(),
  z.object({action:z.literal("release"),id:z.uuid()}).strict(),
  z.object({action:z.literal("upload"),manifest:manifestSchema}).strict(),
  z.object({action:z.literal("write"),id:z.uuid(),index:blockIndex,data:z.string().min(1).max(Math.ceil(CHUNK_BYTES/3)*4)}).strict(),
  z.object({action:z.literal("commit"),id:z.uuid()}).strict(),
]);

async function start(tx:Prisma.TransactionClient,deviceId:string,direction:Direction,manifest:Manifest) {
  // One transfer per direction for the authenticated device. Replacing a
  // previous transport never changes the durable business pending receipt.
  await tx.businessReplicaTransfer.deleteMany({where:{deviceId,OR:[{direction},{expiresAt:{lt:new Date()}}]}});
  return tx.businessReplicaTransfer.create({data:{id:randomUUID(),deviceId,direction,...manifest,expiresAt:new Date(Date.now()+ttl)}});
}
async function owned(tx:Prisma.TransactionClient,deviceId:string,id:string,direction:Direction) {
  const transfer=await tx.businessReplicaTransfer.findFirst({where:{id,deviceId,direction,expiresAt:{gt:new Date()}}});
  if(!transfer)throw new AppError("TRANSFER_EXPIRED","La transferencia caducó o no pertenece al dispositivo. Se reintentará.",409);
  return transfer;
}
const details=(transfer:{id:string;size:number;chunks:number;hash:string})=>({id:transfer.id,manifest:{size:transfer.size,chunks:transfer.chunks,hash:transfer.hash}});

export async function exchange(deviceId:string,input:z.infer<typeof transferSchema>) {
  switch(input.action) {
    case "download": {
      const remote=await cloudSnapshot(input.revision);
      if("unchanged" in remote)return remote;
      const {manifest,parts}=encodeTransfer(remote);
      return transact(async tx=>{
        const transfer=await start(tx,deviceId,"DOWNLOAD",manifest);
        // Bound each database request independently of the total snapshot size.
        for(let i=0;i<parts.length;i+=4){
          await tx.businessReplicaChunk.createMany({data:parts.slice(i,i+4).map((data,index)=>({transferId:transfer.id,index:i+index,data}))});
        }
        return details(transfer);
      });
    }
    case "read": return transact(async tx=>{
      const transfer=await owned(tx,deviceId,input.id,"DOWNLOAD");
      const chunk=await tx.businessReplicaChunk.findUnique({where:{transferId_index:{transferId:transfer.id,index:input.index}}});
      if(!chunk)throw new AppError("TRANSFER_INCOMPLETE","No existe el bloque solicitado.",409);
      return {index:chunk.index,data:Buffer.from(chunk.data).toString("base64")};
    });
    case "release": {
      // A device can release only its own download; never any upload or receipt.
      await db.businessReplicaTransfer.deleteMany({where:{id:input.id,deviceId,direction:"DOWNLOAD"}});
      return {released:true};
    }
    case "upload": return transact(async tx=>details(await start(tx,deviceId,"UPLOAD",input.manifest)));
    case "write": return transact(async tx=>{
      const transfer=await owned(tx,deviceId,input.id,"UPLOAD");
      const decoded=decodeBlock(input.data,transfer,input.index);
      // Retried blocks must be byte-identical; never modify a previously staged part.
      const chunk=await tx.businessReplicaChunk.upsert({
        where:{transferId_index:{transferId:transfer.id,index:input.index}},
        create:{transferId:transfer.id,index:input.index,data:decoded},update:{},
      });
      if(!Buffer.from(chunk.data).equals(decoded))throw new AppError("INVALID_TRANSFER","El bloque no coincide con la entrega original.",409);
      return {index:input.index};
    });
    case "commit": {
      // Read exactly the authenticated immutable staged parts. No stock,
      // balances or other business records are touched until all verify.
      const payload=await transact(async tx=>{
        const transfer=await owned(tx,deviceId,input.id,"UPLOAD");
        const parts:Uint8Array[]=[];
        for(let index=0;index<transfer.chunks;index+=4){
          const chunks=await tx.businessReplicaChunk.findMany({where:{transferId:transfer.id,index:{gte:index,lt:index+4}},orderBy:{index:"asc"}});
          if(chunks.length!==Math.min(4,transfer.chunks-index)||chunks.some((chunk,i)=>chunk.index!==index+i))
            throw new AppError("TRANSFER_INCOMPLETE","Faltan bloques. No se modificó ningún registro.",409);
          parts.push(...chunks.map(chunk=>chunk.data));
        }
        return cloudCommitSchema.parse(decodeTransfer(transfer,parts));
      });
      // Existing idempotent receipt handles a lost HTTP confirmation and retry.
      const receipt=await commitCloud(deviceId,payload);
      await db.businessReplicaTransfer.deleteMany({where:{id:input.id,deviceId,direction:"UPLOAD"}}).catch(()=>{});
      return receipt;
    }
  }
}
