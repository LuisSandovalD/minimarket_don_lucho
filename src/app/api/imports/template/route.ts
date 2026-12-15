import { createExportWorkbook, styleExportSheet } from "@/lib/exports/spreadsheet";
import { exportColumn } from "@/lib/exports/design";
import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { importConfig, importTypes, type ImportEntity } from "@/modules/imports/config";

export async function GET(request:Request){
  await requirePermission("imports.view");
  const type=String(new URL(request.url).searchParams.get("type")??"products") as ImportEntity;
  if(!importTypes.includes(type))return NextResponse.json({success:false,message:"Tipo inválido."},{status:400});
  const config=importConfig[type],wb=createExportWorkbook("Plantilla de "+config.label),sheet=wb.addWorksheet(config.label.toUpperCase());
  const fields = type === "products" ? config.fields.filter(f => !["sku", "barcode"].includes(f.key)) : config.fields;
  sheet.columns=fields.map(f=>({header:f.label,key:f.key,width:22}));
  const examples:Record<ImportEntity,Record<string,unknown>>={
    products:{name:"Producto ejemplo",category:"Abarrotes",brand:"Marca",unit:"und",purchasePrice:2.5,salePrice:3.5,stock:20,minimumStock:5},
    customers:{firstName:"Luis",lastName:"Pérez",dni:"12345678",phone:"999999999",email:"cliente@correo.com",address:"Cañete",creditLimit:100},
    suppliers:{legalName:"Proveedor Ejemplo SAC",tradeName:"Proveedor Ejemplo",ruc:"20123456789",contactName:"Juan Pérez",phone:"999999999",email:"ventas@proveedor.com"},
    inventory:{sku:"Producto ejemplo",stock:35,reason:"Conteo físico"},
    sales:{customer:"12345678",sku:"Producto ejemplo",quantity:2,unitPrice:3.5,paymentMethod:"CASH"}
  };
  sheet.addRow(examples[type]);styleExportSheet(sheet,"Plantilla de "+config.label,fields.map(f=>exportColumn(f.label)),config.required);
  const instructions=wb.addWorksheet("INSTRUCCIONES");instructions.columns=[{header:"Tema",key:"topic",width:28},{header:"Detalle",key:"detail",width:100}];instructions.addRows([
    {topic:"Tipo",detail:config.label},{topic:"Descripción",detail:config.description},{topic:"Campos obligatorios",detail:config.required.length?config.required.map(key => config.fields.find(field => field.key === key)?.label ?? key).join(", "):"No hay campos técnicos obligatorios; clientes requiere nombres o razón social."},{topic:"Filas",detail:"Máximo 5000 filas por archivo."},{topic:"Ventas",detail:type==="sales"?"Varias filas con la misma Referencia venta se agrupan en una sola venta. Requiere caja abierta y productos/clientes existentes.":"—"},{topic:"Decimales",detail:"Se admite 3.5, 3,50 o S/ 3.50."}
  ]);
  if (type === "products") instructions.addRow({ topic: "Códigos", detail: "El SKU, el QR y el código de barras interno se generan al importar. Si tu archivo ya contiene el código de barras del fabricante, puedes mapearlo y conservarlo para escanear." });
  if (type === "inventory" || type === "sales") instructions.addRow({ topic: "Producto", detail: "Usa el nombre exacto de un producto del catálogo. Si hay varios con el mismo nombre, copia su SKU o código de barras existente." });
  styleExportSheet(instructions,"Instrucciones de importación",[{label:"Tema",width:28,kind:"text"},{label:"Detalle",width:100,kind:"text"}]);
  const buffer=await wb.xlsx.writeBuffer();
  return new NextResponse(Buffer.from(buffer),{headers:{"cache-control":"private, no-store","content-type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","content-disposition":`attachment; filename=plantilla_${type}_don_lucho.xlsx`}});
}
