import { Readable } from "node:stream";
import ExcelJS from "exceljs";

export async function readImportSheet(file: File) {
  const workbook = new ExcelJS.Workbook();
  const buffer = Buffer.from(await file.arrayBuffer());
  if (file.name.toLowerCase().endsWith(".csv")) {
    return workbook.csv.read(Readable.from([buffer]), { map: value => value });
  }
  await workbook.xlsx.load(buffer as never);
  return workbook.worksheets[0];
}

export function importCellText(cell: ExcelJS.Cell) {
  return cell.type === ExcelJS.ValueType.Formula ? String(cell.result ?? "") : cell.text;
}
