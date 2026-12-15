import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, it, expect } from "vitest";
import { exportColumn } from "./design";
import { createExportWorkbook, styleExportSheet, addExportSummary, csvExport } from "./spreadsheet";
import { reportPdf, wrapPdfText } from "./pdf";
describe("exportaciones de gestión",()=>{
  it("retains first-row import headers, identifiers, and numeric values after Excel serialization",async()=>{
    const wb=createExportWorkbook("Productos"),sheet=wb.addWorksheet("Productos");
    sheet.columns=[{header:"DNI",key:"dni"},{header:"Precio venta",key:"price"},{header:"Stock",key:"stock"}];
    sheet.addRow({dni:"00123456",price:"2.50",stock:"24"});
    styleExportSheet(sheet,"Productos",["DNI","Precio venta","Stock"].map(exportColumn));
    addExportSummary(wb,"Productos",1);
    const result=new ExcelJS.Workbook();await result.xlsx.load(await wb.xlsx.writeBuffer());
    const data=result.worksheets[0];
    expect(data.getCell("A1").value).toBe("DNI");
    expect(data.getCell("A2").value).toBe("00123456");
    expect(data.getCell("B2").value).toBe(2.5);
    expect(data.getCell("C2").value).toBe(24);
    expect(data.getCell("B2").numFmt).toContain("S/");
    expect(data.views[0].state).toBe("frozen");
    expect(result.worksheets[1].name).toBe("Resumen");
  });
  it("encodes CSV with BOM, escaped fields and formula protection",()=>{
    const csv=csvExport(["Nombre","Stock","DNI"].map(exportColumn),[['Ana, "Pérez"',-5,"00123456"],["=2+2",0,"12345678"]]).toString("utf8");
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('"Ana, ""Pérez""","-5","00123456"');
    expect(csv).toContain("\"'=2+2\"");
    expect(csv).toContain("\r\n");
  });
  it("wraps long text inside cells and paginates beyond the previous 35-record limit",async()=>{
    const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica);
    const lines=wrapPdfText("Producto con descripción extensa "+"X".repeat(100),font,9,70);
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.every(line=>font.widthOfTextAtSize(line,9)<=70)).toBe(true);
    const pdf=await reportPdf("Reporte de productos",["SKU","Producto","Precio venta"].map(exportColumn),Array.from({length:80},(_,i)=>["DL-"+i,"Producto número "+i,"2.50"]),"Catálogo");
    const loaded=await PDFDocument.load(pdf);
    expect(loaded.getPageCount()).toBeGreaterThan(2);
    expect(loaded.getTitle()).toBe("Reporte de productos");
  });
  it("produces a valid report with zero rows",async()=>{
    const bytes=await reportPdf("Reporte de ventas",["Código","Total"].map(exportColumn),[],"Sin ventas");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});
