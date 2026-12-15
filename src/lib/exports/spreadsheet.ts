import ExcelJS from "exceljs";
import { EXPORT_BRAND, EXPORT_COLORS as C, exportDate, exportColumn, type ExportColumn, type ExportValue } from "./design";
const argb=(value:string)=>"FF"+value;
const fill=(color:string):ExcelJS.Fill=>({type:"pattern",pattern:"solid",fgColor:{argb:argb(color)}});
export function createExportWorkbook(title:string) {
  const wb=new ExcelJS.Workbook();
  wb.creator=EXPORT_BRAND;wb.title=title;wb.subject="Gestión comercial";wb.created=new Date();
  return wb;
}
// Keep the first row as the actual column headers for import compatibility.
export function styleExportSheet(sheet:ExcelJS.Worksheet, title:string, columns?:ExportColumn[], requiredKeys:string[]=[]){
  const count=sheet.columnCount, rowCount=sheet.rowCount;
  if(!count)return;
  const specs=columns??Array.from({length:count},(_,i)=>exportColumn(sheet.getCell(1,i+1).text));
  sheet.views=[{state:"frozen",ySplit:1,showGridLines:false}];
  sheet.properties.defaultRowHeight=21;
  sheet.properties.tabColor={argb:argb(C.ink)};
  sheet.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,sheet.rowCount),column:count}};
  sheet.pageSetup={paperSize:9,orientation:count>5?"landscape":"portrait",fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:"1:1",margins:{left:.3,right:.3,top:.55,bottom:.55,header:.25,footer:.25}};
  sheet.headerFooter={oddHeader:`&L&B${EXPORT_BRAND}&R${title}`,oddFooter:"&LDocumento de gestión interna&RPágina &P de &N"};
  sheet.getRow(1).height=33;
  for(let c=1;c<=count;c++){
    const spec=specs[c-1]??exportColumn(sheet.getCell(1,c).text);
    const col=sheet.getColumn(c);
    col.width=spec.width??22;
    if(spec.kind==="text")col.numFmt="@";
    const head=sheet.getCell(1,c);
    head.font={name:"Calibri",bold:true,size:11,color:{argb:argb(C.white)}};
    head.fill=fill(C.ink);head.alignment={vertical:"middle",wrapText:true};
    if(requiredKeys.includes(String(col.key)))head.note="Campo obligatorio";
    for(let r=2;r<=rowCount;r++){
      const cell=sheet.getCell(r,c);
      cell.font={name:"Calibri",size:11,color:{argb:argb(C.ink)}};
      cell.fill=fill(r%2===0?C.alternate:C.white);
      cell.alignment={vertical:"middle",horizontal:spec.kind==="money"||spec.kind==="number"?"right":"left",wrapText:true};
      cell.border={bottom:{style:"hair",color:{argb:argb(C.border)}}};
      const raw=cell.value;
      if(spec.kind==="date"&&typeof raw==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(raw)&&Number.isFinite(Date.parse(raw))){
        // Excel has no timezone; write Peru local wall time to the date serial.
        cell.value=new Date(Date.parse(raw)-5*60*60*1000);cell.numFmt="dd/mm/yyyy hh:mm";
      }
      if((spec.kind==="number"||spec.kind==="money")&&(typeof raw==="number"||typeof raw==="string"&&raw.trim()!==""&&/^-?\d+(\.\d+)?$/.test(raw.trim()))&&Number.isFinite(Number(raw))){
        cell.value=Number(raw);cell.numFmt=spec.kind==="money"?'"S/" #,##0.00##':'#,##0.####';
      }
    }
  }
  for(let r=2;r<=rowCount;r++){
    let lines=1;
    for(let c=1;c<=count;c++){
      const cell=sheet.getCell(r,c);
      const width=sheet.getColumn(c).width??22;
      const text=cell.text;
      lines=Math.max(lines,text.split(/\r?\n/).reduce((sum,line)=>sum+Math.max(1,Math.ceil(line.length/Math.max(8,width-3))),0));
    }
    sheet.getRow(r).height=Math.min(180,Math.max(23,lines*15+9));
  }
}
export function addExportSummary(wb:ExcelJS.Workbook,title:string,count:number,context?:string,limit?:number){
  const sheet=wb.addWorksheet("Resumen");
  sheet.columns=[{width:24},{width:25},{width:25},{width:25}];
  sheet.views=[{showGridLines:false}];
  sheet.mergeCells("A1:D2");sheet.getCell("A1").value=EXPORT_BRAND;sheet.getCell("A1").font={name:"Calibri",size:20,bold:true,color:{argb:argb(C.white)}};sheet.getCell("A1").fill=fill(C.ink);sheet.getCell("A1").alignment={vertical:"middle",horizontal:"left",indent:1};
  sheet.getRow(1).height=26;sheet.getRow(2).height=21;
  sheet.mergeCells("A4:D4");sheet.getCell("A4").value=title;sheet.getCell("A4").font={name:"Calibri",size:16,bold:true,color:{argb:argb(C.ink)}};sheet.getRow(4).height=26;
  const details=[["Registros exportados",count],["Generado (Lima)",exportDate()],["Alcance",context??"Datos del catálogo"],...(limit&&count>=limit?[["Límite",`Se alcanzó el máximo de ${limit} registros por descarga.`]]:[])];
  details.forEach(([label,value],i)=>{const row=6+i;sheet.mergeCells(row,2,row,4);const a=sheet.getCell(row,1),b=sheet.getCell(row,2);a.value=label;b.value=value;a.font={name:"Calibri",bold:true,color:{argb:argb(C.muted)}};b.font={name:"Calibri",size:12,color:{argb:argb(C.ink)}};a.fill=fill(C.alternate);b.fill=fill(C.alternate);a.alignment={vertical:"middle",wrapText:true};b.alignment={vertical:"middle",wrapText:true};sheet.getRow(row).height=36;});
  sheet.mergeCells("A12:D12");sheet.getCell("A12").value="Consulta la primera hoja para filtrar y analizar los registros.";sheet.getCell("A12").font={italic:true,color:{argb:argb(C.muted)}};
}
export function csvSafeValue(value:ExportValue,column:ExportColumn):string {
  const text=String(value);
  if((column.kind==="number"||column.kind==="money")&&/^-?\d+(\.\d+)?$/.test(text))return text;
  // Prevent spreadsheet formula execution while preserving the usual CSV schema.
  return /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text)||/^[\t\r\n]/.test(text)?"'"+text:text;
}
export function csvExport(columns:ExportColumn[],rows:ExportValue[][]):Buffer {
  const quote=(value:string)=>'"'+value.replace(/"/g,'""')+'"';
  return Buffer.from("\uFEFF"+[columns.map(c=>quote(c.label)).join(","),...rows.map(row=>columns.map((column,i)=>quote(csvSafeValue(row[i]??"",column))).join(","))].join("\r\n")+"\r\n","utf8");
}
