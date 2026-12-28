import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { TABLES, metadata, logicalId, revision, ensureSnapshot, type Snapshot, type Row, type Table } from "./model";
import { canonicalize, materialize } from "./database";
import { mergeSnapshots } from "./merge";

const empty = () => Object.fromEntries(TABLES.map(table=>[table,[]])) as unknown as Snapshot;
const row = (table:Table, patch:Row={}):Row => Object.fromEntries(metadata[table].fields.map(field=>{
  if(Object.hasOwn(patch,field.name))return [field.name,patch[field.name]];
  if(!field.isRequired)return [field.name,null];
  if(field.kind==="enum")return [field.name,Prisma.dmmf.datamodel.enums.find(e=>e.name===field.type)!.values[0].name];
  return [field.name,field.type==="String"?"test-"+field.name:field.type==="Decimal"?"0.0000":field.type==="BigInt"?"0":field.type==="Boolean"?false:field.type==="DateTime"?"2026-12-23T10:00:00":field.type==="Int"?1:{}];
}));
const clone = (snapshot:Snapshot) => structuredClone(snapshot);

describe("Conciliación de tablas comerciales",()=>{
  it("cubre las tablas comerciales pero no credenciales, roles ni sesiones",()=>{
    for(const name of ["Product","ProductBarcode","Purchase","PurchaseItem","Sale","SaleItem","SalePayment","InventoryMovement","CustomerCredit","CreditPayment","CreditPaymentAllocation","CashSession","CashMovement","Expense","PromotionProduct","BusinessSettings","ImportJob","CreditCollectionDue"]) expect(TABLES).toContain(name);
    for(const name of ["User","Session","Role","RolePermission","SyncDeviceCredential","EmailVerificationToken","PasswordResetToken"]) expect(TABLES).not.toContain(name);
    expect(()=>ensureSnapshot({...empty(),User:[{passwordHash:"secret"}]})).toThrow();
  });
  it("reconoce catálogos sembrados con IDs diferentes y conserva las relaciones físicas",()=>{
    const category=(id:string)=>row("ProductCategory",{id,name:"Abarrotes",slug:"abarrotes",active:true});
    const unit=(id:string)=>row("UnitOfMeasure",{id,name:"Unidad",symbol:"und",active:true});
    const product=row("Product",{id:"p-local",sku:"DL-000100",name:"Arroz",qrCode:"DL-000100",categoryId:"cat-local",unitOfMeasureId:"unit-local"});
    const local=canonicalize([{table:"ProductCategory",row:category("cat-local")},{table:"UnitOfMeasure",row:unit("unit-local")},{table:"Product",row:product}],[]);
    const cloud=canonicalize([{table:"ProductCategory",row:category("cat-cloud")},{table:"UnitOfMeasure",row:unit("unit-cloud")}],[]);
    const merged=mergeSnapshots(null,local.snapshot,cloud.snapshot);
    expect(merged.ProductCategory).toHaveLength(1);
    expect(merged.UnitOfMeasure).toHaveLength(1);
    expect(merged.Product).toHaveLength(1);
    const changes=materialize(cloud,merged);
    expect(changes.upserts.Product[0]).toMatchObject({id:"p-local",categoryId:"cat-cloud",unitOfMeasureId:"unit-cloud"});
    expect(changes.upserts.ProductCategory).toHaveLength(0);
    expect(changes.upserts.UnitOfMeasure).toHaveLength(0);
  });
  it("asocia autores por correo sin transferir contraseña ni ID de cuenta",()=>{
    const customer=row("Customer",{id:"customer",general:false});
    const unit=row("UnitOfMeasure",{id:"unit",symbol:"und",name:"Unidad"});
    const product=row("Product",{id:"p",sku:"SKU",unitOfMeasureId:"unit"});
    const movement=row("InventoryMovement",{id:"m",productId:"p",userId:"local-user",quantity:"2.0000"});
    const local=canonicalize([{table:"Customer",row:customer},{table:"UnitOfMeasure",row:unit},{table:"Product",row:product},{table:"InventoryMovement",row:movement}],[{id:"local-user",email:"ADMIN@example.test"}]);
    const cloud=canonicalize([],[{id:"cloud-user",email:"admin@example.test"}]);
    const merged=mergeSnapshots(null,local.snapshot,cloud.snapshot);
    expect(materialize(cloud,merged).upserts.InventoryMovement[0].userId).toBe("cloud-user");
    expect(()=>materialize(canonicalize([],[]),merged)).toThrow(/mismo correo/);
  });
  it("concilia ventas y clientes independientes en ambas direcciones sin eliminar datos iniciales",()=>{
    const l=empty(),r=empty();
    l.Product.push(row("Product",{id:"p1",sku:"DL-1",name:"Arroz"}));
    l.Sale.push(row("Sale",{id:"s1",code:"V-1",idempotencyKey:"id1"}));
    l.SaleItem.push(row("SaleItem",{id:"item",saleId:"s1",productId:"p1"}));
    r.Customer.push(row("Customer",{id:"c2"}));
    const m=mergeSnapshots(null,l,r);
    expect(m.Product).toHaveLength(1);
    expect(m.SaleItem[0].saleId).toBe("s1");
    expect(m.Customer).toHaveLength(1);
    expect(revision(mergeSnapshots(m,m,m))).toBe(revision(m));
  });
  it("no confunde dos productos distintos con el mismo SKU legado",()=>{
    const l=empty(),r=empty();
    l.Product.push(row("Product",{id:"l",sku:"DL-1"}));
    r.Product.push(row("Product",{id:"r",sku:"DL-1"}));
    expect(()=>mergeSnapshots(null,l,r)).toThrow(/código repetido/);
  });
  it("bloquea dos ventas simultáneas del mismo stock incluso si terminan en el mismo valor",()=>{
    const b=empty();
    b.Product.push(row("Product",{id:"p",sku:"DL-1",stock:"10.0000"}));
    const l=clone(b),r=clone(b);
    l.Product[0].stock="9.0000";r.Product[0].stock="9.0000";
    expect(()=>mergeSnapshots(b,l,r)).toThrow(/conflictos de sincronización/);
  });
  it("detecta movimientos simultáneos con stock neto igual",()=>{
    const b=empty(),l=clone(b),r=clone(b);
    l.InventoryMovement.push(row("InventoryMovement",{id:"ml",productId:"p"}));
    r.InventoryMovement.push(row("InventoryMovement",{id:"mr",productId:"p"}));
    expect(()=>mergeSnapshots(b,l,r)).toThrow(/movimientos concurrentes/);
  });
  it("permite operaciones simultáneas sobre productos distintos",()=>{
    const b=empty();b.Product.push(row("Product",{id:"p",sku:"DL-1",stock:"10.0000"}),row("Product",{id:"q",sku:"DL-2",stock:"10.0000"}));
    const l=clone(b),r=clone(b);l.Product[0].stock="9.0000";r.Product[1].stock="7.0000";
    expect(mergeSnapshots(b,l,r).Product.map(p=>p.stock)).toEqual(["9.0000","7.0000"]);
  });
  it("preserva ediciones nuevas al completar una entrega que ya se confirmó",()=>{
    const observed=empty();observed.Product.push(row("Product",{id:"a",sku:"DL-1",name:"A"}));
    const now=clone(observed),committed=clone(observed);
    now.Product[0].name="A actualizado localmente";
    committed.Product.push(row("Product",{id:"b",sku:"DL-2",name:"B creado web"}));
    const final=mergeSnapshots(observed,now,committed);
    expect(final.Product.map(p=>p.name)).toEqual(["A actualizado localmente","B creado web"]);
  });
  it("detecta borrado frente a una modificación concurrente",()=>{
    const b=empty();b.Product.push(row("Product",{id:"p",sku:"DL-1"}));
    const r=clone(b);r.Product[0].name="Otro nombre";
    expect(()=>mergeSnapshots(b,empty(),r)).toThrow(/conflictos/);
  });
  it("avanza secuencias sin retroceder",()=>{
    const b=empty(),l=empty(),r=empty();
    b.Sequence.push(row("Sequence",{key:"sku",value:"100"}));
    l.Sequence.push(row("Sequence",{key:"sku",value:"120"}));
    r.Sequence.push(row("Sequence",{key:"sku",value:"105"}));
    expect(mergeSnapshots(b,l,r).Sequence[0].value).toBe("120");
  });
  it("ignora timestamps de siembra, no los valores comerciales",()=>{
    const l=empty(),r=empty();
    const seed=row("Brand",{name:"Gloria",active:true});seed.id=logicalId("Brand",seed);
    l.Brand.push(seed);r.Brand.push({...seed,createdAt:"2026-12-24T00:00:00",updatedAt:"2026-12-24T00:00:00"});
    expect(revision(l)).toBe(revision(r));
    r.Brand[0].active=false;
    expect(revision(l)).not.toBe(revision(r));
  });
  it("bloquea dos aperturas de la misma caja offline",()=>{
    const l=empty(),r=empty();
    l.CashSession.push(row("CashSession",{id:"local-session",status:"OPEN",cashRegisterId:"register",userId:"u"}));
    r.CashSession.push(row("CashSession",{id:"web-session",status:"OPEN",cashRegisterId:"register",userId:"u"}));
    expect(()=>mergeSnapshots(null,l,r)).toThrow(/dos cajas abiertas/);
  });
  it("concilia movimientos simultáneos de una caja abierta sin duplicar el historial",()=>{
    const b=empty();
    b.CashSession.push(row("CashSession",{id:"session",status:"OPEN",openingAmount:"20.00"}));
    b.CashMovement.push(row("CashMovement",{id:"old",cashSessionId:"session",type:"DEPOSIT",paymentMethod:"CASH",amount:"5.00"}));
    const l=clone(b),r=clone(b);
    l.CashMovement.push(row("CashMovement",{id:"local",cashSessionId:"session",type:"SALE",paymentMethod:"CASH",amount:"12.50"}));
    r.CashMovement.push(row("CashMovement",{id:"cloud",cashSessionId:"session",type:"EXPENSE",paymentMethod:"CASH",amount:"-3.25"}));
    const merged=mergeSnapshots(b,l,r);
    expect(merged.CashMovement.map(m=>m.id).sort()).toEqual(["cloud","local","old"]);
    expect(new Prisma.Decimal(String(merged.CashSession[0].openingAmount)).plus(merged.CashMovement.reduce((sum,m)=>sum.plus(String(m.amount)),new Prisma.Decimal(0))).toFixed(2)).toBe("34.25");
    expect(revision(mergeSnapshots(b,merged,r))).toBe(revision(merged));
    expect(revision(mergeSnapshots(null,l,r))).toBe(revision(merged));
    expect(revision(mergeSnapshots(merged,merged,merged))).toBe(revision(merged));
  });
  it("rechaza editar o borrar movimientos ya conciliados y cantidades divergentes con igual ID",()=>{
    const b=empty();
    b.CashSession.push(row("CashSession",{id:"session",status:"OPEN"}));
    b.CashMovement.push(row("CashMovement",{id:"old",cashSessionId:"session",amount:"10.00"}));
    const l=clone(b),r=clone(b);
    l.CashMovement[0].amount="100.00";
    expect(()=>mergeSnapshots(b,l,r)).toThrow(/historial modificado/);
    l.CashMovement=[];
    expect(()=>mergeSnapshots(b,l,r)).toThrow(/historial modificado/);
    const a=clone(b),c=clone(b);
    a.CashMovement.push(row("CashMovement",{id:"new",cashSessionId:"session",amount:"1.00"}));
    c.CashMovement.push(row("CashMovement",{id:"new",cashSessionId:"session",amount:"2.00"}));
    expect(()=>mergeSnapshots(b,a,c)).toThrow(/CashMovement/);
  });
  it("acepta cerrar una caja si el otro nodo ya comparte todos sus movimientos",()=>{
    const b=empty();b.CashSession.push(row("CashSession",{id:"session",status:"OPEN"}));
    const l=clone(b),r=clone(b);
    const movement=row("CashMovement",{id:"payment",cashSessionId:"session"});
    l.CashMovement.push(movement);r.CashMovement.push(movement);
    l.CashSession[0].status="CLOSED";
    expect(mergeSnapshots(b,l,r).CashSession[0].status).toBe("CLOSED");
    r.CashMovement.push(row("CashMovement",{id:"late",cashSessionId:"session"}));
    expect(()=>mergeSnapshots(b,l,r)).toThrow(/cierre de caja concurrente/);
    expect(()=>mergeSnapshots(null,l,{...r,CashSession:l.CashSession})).toThrow(/cierre de caja concurrente/);
  });
  it("no altera el historial de una caja previamente cerrada",()=>{
    const b=empty();b.CashSession.push(row("CashSession",{id:"session",status:"CLOSED"}));
    const l=clone(b),r=clone(b);
    r.CashMovement.push(row("CashMovement",{id:"late",cashSessionId:"session"}));
    expect(()=>mergeSnapshots(b,l,r)).toThrow(/cierre de caja concurrente/);
  });
  it("no permite cerrar caja mientras el otro nodo agrega movimientos",()=>{
    const b=empty();b.CashSession.push(row("CashSession",{id:"session",status:"OPEN"}));
    const l=clone(b),r=clone(b);l.CashSession[0].status="CLOSED";
    r.CashMovement.push(row("CashMovement",{id:"payment",cashSessionId:"session"}));
    expect(()=>mergeSnapshots(b,l,r)).toThrow(/cierre de caja concurrente/);
  });
  it("detecta historiales iniciales divergentes sobre un mismo producto",()=>{
    const l=empty(),r=empty();
    l.InventoryMovement.push(row("InventoryMovement",{id:"local-m",productId:"same-product"}));
    r.InventoryMovement.push(row("InventoryMovement",{id:"cloud-m",productId:"same-product"}));
    expect(()=>mergeSnapshots(null,l,r)).toThrow(/historial inicial divergente/);
  });

});
