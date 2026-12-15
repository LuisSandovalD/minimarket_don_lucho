import { displayLabel } from "@/lib/display-labels";
import { createExportWorkbook, styleExportSheet, addExportSummary, csvExport } from "@/lib/exports/spreadsheet";
import { exportColumn } from "@/lib/exports/design";
import { reportPdf } from "@/lib/exports/pdf";
import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(request:Request){
  await requirePermission("reports.sales");
  const params=new URL(request.url).searchParams;const format=params.get("format")??"xlsx",type=params.get("type")??"sales";const from=params.get("from")?new Date(`${params.get("from")}T00:00:00`):new Date(new Date().getFullYear(),new Date().getMonth(),1);const to=params.get("to")?new Date(`${params.get("to")}T23:59:59.999`):new Date();
  if(!["xlsx","csv","pdf"].includes(format)||!Number.isFinite(from.getTime())||!Number.isFinite(to.getTime())||from>to)return NextResponse.json({success:false,message:"Formato o período inválido."},{status:400});
  const reportNames: Record<string,string> = {sales:"Ventas",inventory:"Inventario",products:"Productos",customers:"Clientes",debtors:"Deudores",purchases:"Compras",expenses:"Gastos",cash:"Caja"};
  let headers:string[]=[];let rows:(string|number)[][]=[];
  if(type==="sales"){const data=await db.sale.findMany({where:{createdAt:{gte:from,lte:to},status:{not:"CANCELLED"}},include:{customer:true,user:true},orderBy:{createdAt:"asc"},take:10000});headers=["Código","Fecha","Cliente","Cajero","Total","Estado"];rows=data.map(s=>[s.code,s.createdAt.toISOString(),s.customer.legalName||`${s.customer.firstName??""} ${s.customer.lastName??""}`.trim(),s.user.name,s.total.toString(),displayLabel(s.status)])}
  else if(type==="inventory"){const data=await db.product.findMany({where:{active:true,deletedAt:null},include:{unitOfMeasure:true},orderBy:{name:"asc"},take:10000});headers=["SKU","Producto","Stock","Mínimo","Unidad","Costo promedio","Valor stock"];rows=data.map(x=>[x.sku,x.name,x.stock.toString(),x.minimumStock.toString(),x.unitOfMeasure.symbol,x.averageCost.toString(),(Number(x.averageCost)*Number(x.stock)).toFixed(2)])}
  else if(type==="products"){const data=await db.product.findMany({where:{active:true,deletedAt:null},include:{category:true,brand:true,unitOfMeasure:true},orderBy:{name:"asc"},take:10000});headers=["SKU","Producto","Categoría","Marca","Unidad","Precio venta","Stock"];rows=data.map(x=>[x.sku,x.name,x.category?.name??"",x.brand?.name??"",x.unitOfMeasure.symbol,x.salePrice.toString(),x.stock.toString()])}
  else if(type==="customers"||type==="debtors"){const data=await db.customer.findMany({where:{general:false,active:true},include:{credit:true},orderBy:{updatedAt:"desc"},take:10000});const list=type==="debtors"?data.filter(x=>Number(x.credit?.balance??0)>0):data;headers=["Cliente","DNI","RUC","Teléfono","Correo","Deuda","Límite crédito"];rows=list.map(x=>[x.legalName||`${x.firstName??""} ${x.lastName??""}`.trim(),x.dni??"",x.ruc??"",x.phone??"",x.email??"",String(x.credit?.balance??0),x.creditLimit.toString()])}
  else if(type==="purchases"){const data=await db.purchase.findMany({where:{purchasedAt:{gte:from,lte:to}},include:{supplier:true,user:true},orderBy:{purchasedAt:"asc"},take:10000});headers=["Código","Fecha","Proveedor","Usuario","Total","Estado"];rows=data.map(x=>[x.code,x.purchasedAt.toISOString(),x.supplier.tradeName||x.supplier.legalName,x.user.name,x.total.toString(),displayLabel(x.status)])}
  else if(type==="expenses"){const data=await db.expense.findMany({where:{createdAt:{gte:from,lte:to},status:"ACTIVE"},include:{category:true,user:true},orderBy:{createdAt:"asc"},take:10000});headers=["Fecha","Categoría","Descripción","Método","Monto","Usuario"];rows=data.map(x=>[x.createdAt.toISOString(),x.category.name,x.description,displayLabel(x.paymentMethod),x.amount.toString(),x.user.name])}
  else if(type==="cash"){const data=await db.cashMovement.findMany({where:{createdAt:{gte:from,lte:to}},include:{user:true},orderBy:{createdAt:"asc"},take:10000});headers=["Fecha","Tipo","Método","Descripción","Monto","Usuario"];rows=data.map(x=>[x.createdAt.toISOString(),displayLabel(x.type),displayLabel(x.paymentMethod),x.description??"",x.amount.toString(),x.user.name])}
  else return NextResponse.json({success:false,message:"Tipo de reporte inválido."},{status:400});

  const columns=headers.map(exportColumn),title="Reporte de "+reportNames[type];
  const context=["sales","purchases","expenses","cash"].includes(type)?`Período: ${from.toISOString().slice(0,10)} al ${to.toISOString().slice(0,10)}`:"Consulta del catálogo al momento de la descarga";
  const send=(data:Uint8Array,mime:string)=>new NextResponse(Buffer.from(data),{headers:{"content-type":mime,"content-disposition":`attachment; filename="reporte-${type}.${format}"`,"cache-control":"private, no-store"}});
  if(format==="csv")return send(csvExport(columns,rows),"text/csv; charset=utf-8");
  if(format==="xlsx"){
    const wb=createExportWorkbook(title),sheet=wb.addWorksheet(reportNames[type]);
    sheet.columns=headers.map((header,index)=>({header,key:String(index)}));rows.forEach(row=>sheet.addRow(row));
    styleExportSheet(sheet,title,columns);addExportSummary(wb,title,rows.length,context+(columns.some(c=>c.kind==="date")?" · Fechas en hora de Lima":""),10000);
    return send(Buffer.from(await wb.xlsx.writeBuffer()),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }
  if(format==="pdf")return send(await reportPdf(title,columns,rows,context),"application/pdf");
  return NextResponse.json({success:false,message:"Formato inválido."},{status:400});
}
