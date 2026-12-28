import { afterAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { randomBytes, randomUUID } from "node:crypto";
import { encodeTransfer, decodeTransfer } from "./transport";
import { exchange, transferSchema } from "./transfer-service";
import { db as transferDb } from "@/lib/db";
import { capture, applySnapshot } from "./database";
import { mergeSnapshots } from "./merge";
import { revision } from "./model";
import { createSaleAs } from "@/modules/sales/service";

vi.mock("@/lib/auth", () => ({ requirePermission: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

vi.mock("@/lib/db", async()=>{
  const {PrismaClient}=await import("@prisma/client");
  const url=process.env.REPLICA_TEST_WEB_URL;
  const parsed=url?new URL(url):null;
  const safe=parsed&&["localhost","127.0.0.1"].includes(parsed.hostname)&&parsed.pathname==="/minimarket_replica_test"&&parsed.searchParams.get("schema")==="replica_web";
  return {db:new PrismaClient({datasourceUrl:safe?url:"postgresql://postgres:postgres@127.0.0.1:5432/minimarket_replica_test?schema=replica_web"})};
});
const localUrl=process.env.REPLICA_TEST_LOCAL_URL;
const webUrl=process.env.REPLICA_TEST_WEB_URL;
const safe=(url:string|undefined)=>{
  if(!url)return false;
  const u=new URL(url);
  return ["localhost","127.0.0.1"].includes(u.hostname)&&u.pathname==="/minimarket_replica_test"&&["replica_local","replica_web"].includes(u.searchParams.get("schema")??"");
};
const enabled=safe(localUrl)&&safe(webUrl)&&localUrl!==webUrl;
const local=enabled?new PrismaClient({datasourceUrl:localUrl}):null;
const web=enabled?new PrismaClient({datasourceUrl:webUrl}):null;
afterAll(async()=>{await local?.$disconnect();await web?.$disconnect();await transferDb.$disconnect();});

describe.skipIf(!enabled)("Réplica real en dos esquemas PostgreSQL aislados",()=>{
  it("concilia productos, inventario, venta, caja y fiado con IDs de catálogos y usuarios distintos",async()=>{
    const a=local!,b=web!;
    // The schema names/database are deliberately restricted to a throwaway test DB.
    const seed=async(client:PrismaClient,label:string)=>{
      const user=await client.user.create({data:{name:"Administrador",email:"replica-test@example.test",passwordHash:"not-a-real-password-hash"}});
      const category=await client.productCategory.create({data:{name:"Abarrotes",slug:"abarrotes"}});
      const unit=await client.unitOfMeasure.create({data:{name:"Unidad",symbol:"und",type:"QUANTITY"}});
      const cash=await client.cashRegister.create({data:{name:"Caja principal"}});
      const general=await client.customer.create({data:{legalName:"CLIENTE GENERAL",general:true}});
      await client.businessSettings.create({data:{id:"singleton",...(label==="web"?{phone:"123456789"}:{})}});
      return {user,category,unit,cash,general};
    };
    const x=await seed(a,"local"),y=await seed(b,"web");
    const p=await a.product.create({data:{sku:"DL-DTEST-001",name:"Arroz",unitOfMeasureId:x.unit.id,categoryId:x.category.id,salePrice:5,purchasePrice:2,averageCost:2,lastCost:2,stock:9,barcodes:{create:{code:"DL-DTEST-001",type:"CODE128",primary:true}}}});
    const c=await a.customer.create({data:{firstName:"Cliente",lastName:"Prueba"}});
    const session=await a.cashSession.create({data:{cashRegisterId:x.cash.id,userId:x.user.id,openingAmount:20}});
    const sale=await a.sale.create({data:{code:"V-DTEST-001",customerId:c.id,userId:x.user.id,cashSessionId:session.id,subtotal:5,total:5,creditAmount:5,status:"CREDIT_PENDING",idempotencyKey:"one-test-sale",items:{create:{productId:p.id,quantity:1,unitPrice:5,unitCost:2,subtotal:5}},payments:{create:{method:"CREDIT",amount:5}}}});
    const credit=await a.customerCredit.create({data:{customerId:c.id,balance:5,movements:{create:{type:"CHARGE",amount:5,balanceAfter:5,userId:x.user.id,referenceType:"Sale",referenceId:sale.id}}}});
    await a.inventoryMovement.create({data:{productId:p.id,previousStock:10,quantity:-1,resultingStock:9,type:"SALE",userId:x.user.id,referenceType:"SALE",referenceId:sale.id}});
    const q=await b.product.create({data:{sku:"DL-WEB-001",name:"Aceite",unitOfMeasureId:y.unit.id,salePrice:7,stock:20}});
    const captureDb=(client:PrismaClient)=>client.$transaction(capture,{isolationLevel:"Serializable",timeout:40000});
    const la=await captureDb(a),wb=await captureDb(b);
    const target=mergeSnapshots(null,la.snapshot,wb.snapshot);
    await b.$transaction(async tx=>applySnapshot(tx,await capture(tx),target),{isolationLevel:"Serializable",timeout:40000});
    await a.$transaction(async tx=>applySnapshot(tx,await capture(tx),target),{isolationLevel:"Serializable",timeout:40000});
    expect(revision((await captureDb(a)).snapshot)).toBe(revision((await captureDb(b)).snapshot));
    expect(await b.product.findUnique({where:{id:p.id}})).toMatchObject({unitOfMeasureId:y.unit.id,categoryId:y.category.id});
    expect(await a.product.findUnique({where:{id:q.id}})).toMatchObject({unitOfMeasureId:x.unit.id});
    expect(await b.sale.findUnique({where:{id:sale.id},include:{items:true,payments:true}})).toMatchObject({userId:y.user.id,items:[{productId:p.id}],payments:[{method:"CREDIT"}]});
    const replicatedCredit=await b.customerCredit.findUnique({where:{customerId:c.id},include:{movements:true}});
    expect(replicatedCredit?.balance.toString()).toBe("5");
    expect(replicatedCredit?.movements[0].creditId).toBe(replicatedCredit?.id);
    expect((await a.customerCredit.findUnique({where:{id:credit.id}}))?.balance.toString()).toBe("5");
    expect(await a.product.count()).toBe(2);
    expect(await b.product.count()).toBe(2);
    const again=await captureDb(b);
    await b.$transaction(async tx=>applySnapshot(tx,await capture(tx),again.snapshot),{timeout:40000});
    expect(await b.sale.count()).toBe(1);
    expect(await b.inventoryMovement.count()).toBe(1);
    const cashBase=(await captureDb(a)).snapshot;
    await a.cashMovement.create({data:{cashSessionId:session.id,userId:x.user.id,type:"DEPOSIT",paymentMethod:"CASH",amount:"12.50"}});
    await b.cashMovement.create({data:{cashSessionId:session.id,userId:y.user.id,type:"WITHDRAWAL",paymentMethod:"CASH",amount:"-3.25"}});
    const cashMerged=mergeSnapshots(cashBase,(await captureDb(a)).snapshot,(await captureDb(b)).snapshot);
    for(const client of [a,b]){
      await client.$transaction(async tx=>applySnapshot(tx,await capture(tx),cashMerged),{isolationLevel:"Serializable",timeout:40000});
      const movements=await client.cashMovement.aggregate({where:{cashSessionId:session.id,paymentMethod:"CASH"},_sum:{amount:true},_count:true});
      expect(movements._count).toBe(2);
      expect(movements._sum.amount?.toString()).toBe("9.25");
      expect(revision((await captureDb(client)).snapshot)).toBe(revision(cashMerged));
    }
    const base=(await captureDb(a)).snapshot;
    await a.product.update({where:{id:p.id},data:{stock:8}});
    await b.product.update({where:{id:p.id},data:{stock:8}});
    const changedLocal=(await captureDb(a)).snapshot,changedWeb=(await captureDb(b)).snapshot;
    expect(()=>mergeSnapshots(base,changedLocal,changedWeb)).toThrow(/conflictos/);
    expect((await a.product.findUnique({where:{id:p.id}}))?.stock.toString()).toBe("8");
    expect((await b.product.findUnique({where:{id:p.id}}))?.stock.toString()).toBe("8");
  },90000);
  it("transporta una réplica grande en bloques, comprueba el dueño y no aplica entregas incompletas",async()=>{
    const b=web!;
    const device=await b.syncDevice.create({data:{installationId:randomUUID(),name:"Replica test",platform:"WINDOWS",deviceType:"DESKTOP",appVersion:"1.1.0",status:"AUTHORIZED"}});
    const other=await b.syncDevice.create({data:{installationId:randomUUID(),name:"Other",platform:"WINDOWS",deviceType:"DESKTOP",appVersion:"1.1.0",status:"AUTHORIZED"}});
    const call=(body:unknown,deviceId=device.id)=>exchange(deviceId,transferSchema.parse(body));
    const before=(await b.$transaction(capture)).snapshot;
    const merged=structuredClone(before);
    const imageId=randomUUID();
    const bytes=Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),randomBytes(4_000_000)]);
    await local!.localAsset.create({data:{id:imageId,contentType:"image/png",data:bytes}});
    const localCapture=(await local!.$transaction(capture)).snapshot;
    merged.LocalAsset.push(localCapture.LocalAsset.find(asset=>asset.id===imageId)!);
    const pending={id:randomUUID(),expectedRevision:revision(before),merged};
    const packed=encodeTransfer(pending);
    expect(packed.manifest.chunks).toBeGreaterThan(1);
    const stage=async(incomplete:boolean)=>{
      const start=await call({action:"upload",manifest:packed.manifest});
      if(!("id" in start))throw Error("expected transfer");
      const id=start.id;
      await expect(call({action:"write",id,index:0,data:packed.parts[0].toString("base64")},other.id)).rejects.toThrow(/no pertenece/);
      for(const [index,part] of packed.parts.entries()){
        if(incomplete&&index>0)break;
        const body={action:"write",id,index,data:part.toString("base64")};
        await call(body);
        if(index===0)await call(body); // identical retry
      }
      return id;
    };
    const incomplete=await stage(true);
    await expect(call({action:"commit",id:incomplete})).rejects.toThrow(/Faltan bloques/);
    expect(await b.localAsset.findUnique({where:{id:imageId}})).toBeNull();
    expect(await b.businessReplicaReceipt.findUnique({where:{id:pending.id}})).toBeNull();
    const completed=await call({action:"commit",id:await stage(false)});
    expect(completed).toMatchObject({id:pending.id,revision:revision(merged)});
    expect(Buffer.from((await b.localAsset.findUniqueOrThrow({where:{id:imageId}})).data).equals(bytes)).toBe(true);
    // Confirmation lost after cloud commit: upload again, same business receipt.
    expect(await call({action:"commit",id:await stage(false)})).toEqual(completed);
    expect(await b.businessReplicaReceipt.count({where:{id:pending.id}})).toBe(1);
    const download=await call({action:"download"});
    if(!("manifest" in download)||!("id" in download))throw Error("expected download");
    await expect(call({action:"read",id:download.id,index:0},other.id)).rejects.toThrow(/no pertenece/);
    const parts:Buffer[]=[];
    for(let i=0;i<download.manifest.chunks;i++){
      const block=await call({action:"read",id:download.id,index:i});
      if(!("data" in block)||typeof block.data!=="string")throw Error("expected part");
      parts.push(Buffer.from(block.data,"base64"));
    }
    expect(decodeTransfer(download.manifest,parts)).toMatchObject({revision:revision(merged)});
    expect(await call({action:"download",revision:revision(merged)})).toMatchObject({unchanged:true});
    await call({action:"release",id:download.id});
  },120000);


  it("registra una venta en efectivo en escritorio vinculado con el usuario real y sin duplicarla", async () => {
    const b = web!;
    const unique = randomUUID();
    const owner = await b.user.create({ data: { name: "Dueño", email: `owner-${unique}@example.test`, passwordHash: "test-only" } });
    const seller = await b.user.create({ data: { name: "Cajero", email: `seller-${unique}@example.test`, passwordHash: "test-only" } });
    const device = await b.syncDevice.create({ data: { installationId: randomUUID(), name: "Escritorio vinculado", platform: "WINDOWS", deviceType: "DESKTOP", appVersion: "1.1.0", status: "AUTHORIZED", userId: owner.id } });
    const register = await b.cashRegister.create({ data: { name: `Caja ${unique}` } });
    const session = await b.cashSession.create({ data: { cashRegisterId: register.id, userId: seller.id, openingAmount: 10 } });
    const customer = await b.customer.create({ data: { firstName: "Cliente", lastName: "Venta de prueba" } });
    const unit = await b.unitOfMeasure.create({ data: { name: "Unidad prueba", symbol: unique, type: "QUANTITY" } });
    const product = await b.product.create({ data: { sku: `VENTA-${unique}`, name: "Harina", unitOfMeasureId: unit.id, salePrice: 1.50, stock: 24 } });
    const payload = { idempotencyKey: randomUUID(), customerId: customer.id, items: [{ productId: product.id, quantity: 1, unitPrice: 1.50 }], payments: [{ method: "CASH", amount: 1.50, receivedAmount: 1.50 }] };
    const actor = { id: seller.id, permissions: ["sales.create"] };
    vi.stubEnv("MDL_DESKTOP_MODE", "1");
    vi.stubEnv("MDL_SYNC_DEVICE_ID", device.id);
    vi.stubEnv("MDL_SYNC_CODE_NAMESPACE", "abcdef123456");
    try {
      const sale = await createSaleAs(payload, actor);
      expect(sale.total.toString()).toBe("1.5");
      expect(sale.status).toBe("COMPLETED");
      expect((await createSaleAs(payload, actor)).id).toBe(sale.id);
      expect(await b.sale.count({ where: { idempotencyKey: payload.idempotencyKey } })).toBe(1);
      expect((await b.product.findUniqueOrThrow({ where: { id: product.id } })).stock.toString()).toBe("23");
      expect(await b.inventoryMovement.count({ where: { referenceId: sale.id, type: "SALE", userId: seller.id } })).toBe(1);
      expect(await b.cashMovement.findMany({ where: { referenceId: sale.id, type: "SALE" } })).toMatchObject([{ cashSessionId: session.id, userId: seller.id, paymentMethod: "CASH" }]);
      expect(await b.syncOutboxEvent.findUniqueOrThrow({ where: { operationId: payload.idempotencyKey } })).toMatchObject({ deviceId: device.id, userId: seller.id, entityId: sale.id, status: "PENDING" });
      expect(await b.auditLog.count({ where: { userId: seller.id, resourceId: sale.id, module: "sales", action: "CREATE" } })).toBe(1);
    } finally {
      vi.unstubAllEnvs();
    }
  }, 30000);

});
