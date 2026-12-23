import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { capture, applySnapshot } from "./database";
import { mergeSnapshots } from "./merge";
import { revision } from "./model";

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
afterAll(async()=>{await local?.$disconnect();await web?.$disconnect();});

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
    const base=(await captureDb(a)).snapshot;
    await a.product.update({where:{id:p.id},data:{stock:8}});
    await b.product.update({where:{id:p.id},data:{stock:8}});
    const changedLocal=(await captureDb(a)).snapshot,changedWeb=(await captureDb(b)).snapshot;
    expect(()=>mergeSnapshots(base,changedLocal,changedWeb)).toThrow(/conflictos/);
    expect((await a.product.findUnique({where:{id:p.id}}))?.stock.toString()).toBe("8");
    expect((await b.product.findUnique({where:{id:p.id}}))?.stock.toString()).toBe("8");
  },90000);
});
