export type ExportValue = string | number;
export const EXPORT_BRAND = "Minimarket Don Lucho";
export const EXPORT_COLORS = { ink:"27272A", muted:"52525B", border:"E4E4E7", alternate:"F4F4F5", white:"FFFFFF" } as const;
export const exportDate = (date = new Date()) => new Intl.DateTimeFormat("es-PE",{timeZone:"America/Lima",dateStyle:"medium",timeStyle:"short"}).format(date);
export type ExportColumn = { label:string; width?:number; kind?:"money"|"number"|"date"|"text" };
const normalize = (value:string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/_/g," ");
export function exportColumn(label:string):ExportColumn {
  const name=normalize(label);
  if (/precio|costo|valor stock|^total$|^monto$|^deuda$|limite credito/.test(name)) return {label,width:19,kind:"money"};
  if (/^stock|^minimo$|^cantidad$|^fila$/.test(name)) return {label,width:15,kind:"number"};
  if (/^fecha$/.test(name)) return {label,width:23,kind:"date"};
  return {label,width:/descripcion|detalle|error/.test(name)?42:/nombre|producto|cliente|proveedor|correo|razon social/.test(name)?32:22,kind:"text"};
}
export function exportDisplay(value:ExportValue,column:ExportColumn) {
  if(value==="")return "";
  if(column.kind==="money"&&Number.isFinite(Number(value)))return new Intl.NumberFormat("es-PE",{style:"currency",currency:"PEN"}).format(Number(value));
  if(column.kind==="date"&&!Number.isNaN(Date.parse(String(value))))return exportDate(new Date(String(value)));
  return String(value);
}
