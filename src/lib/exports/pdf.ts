import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { EXPORT_BRAND, exportDate, exportDisplay, type ExportColumn, type ExportValue } from "./design";

export function pdfText(value:unknown,font:PDFFont) {
  const text=String(value??"").normalize("NFC").replace(/\t/g," ").replace(/\r\n?/g,"\n");
  return Array.from(text).map(ch=>{if(ch==="\n")return ch;try{font.encodeText(ch);return ch;}catch{return "?";}}).join("");
}
export function wrapPdfText(text:string,font:PDFFont,size:number,width:number):string[]{
  const lines:string[]=[];
  for(const paragraph of pdfText(text,font).split("\n")){
    let line="";
    for(const word of paragraph.split(/ +/).filter(Boolean)){
      const candidate=line?line+" "+word:word;
      if(font.widthOfTextAtSize(candidate,size)<=width){line=candidate;continue;}
      if(line){lines.push(line);line="";}
      if(font.widthOfTextAtSize(word,size)<=width){line=word;continue;}
      for(const char of word){if(line&&font.widthOfTextAtSize(line+char,size)>width){lines.push(line);line="";}line+=char;}
    }
    lines.push(line);
  }
  return lines.length?lines:[""];
}
const ink=rgb(.13,.13,.15),muted=rgb(.33,.33,.36),border=rgb(.86,.86,.88),alternate=rgb(.96,.96,.97),white=rgb(1,1,1);
export async function reportPdf(title:string,columns:ExportColumn[],rows:ExportValue[][],context:string,limit=10000){
  const pdf=await PDFDocument.create(),regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.setTitle(title);pdf.setAuthor(EXPORT_BRAND);pdf.setSubject("Reporte de gestión comercial");
  const W=841.89,H=595.28,M=34,usable=W-2*M,pad=6,size=9,lineHeight=12,bottom=44;
  const weights=columns.map(c=>c.width??22),sum=weights.reduce((a,b)=>a+b,0),widths=weights.map(w=>usable*w/sum);
  const headerLines=columns.map((c,i)=>wrapPdfText(c.label,bold,size,widths[i]-2*pad));
  const headH=Math.max(...headerLines.map(l=>l.length))*lineHeight+14;
  let page!: PDFPage;
  let y=0;
  function newPage(){
    page=pdf.addPage([W,H]);
    page.drawText(EXPORT_BRAND.toUpperCase(),{x:M,y:H-42,size:10,font:bold,color:muted});
    page.drawText(pdfText(title,bold),{x:M,y:H-68,size:23,font:bold,color:ink});
    const meta=pdfText(`${context} | ${rows.length} registros${rows.length>=limit?" (límite de exportación)":""}`,regular);
    page.drawText(meta,{x:M,y:H-87,size:9,font:regular,color:muted});
    const generated=pdfText("Generado (Lima): "+exportDate(),regular);
    page.drawText(generated,{x:W-M-regular.widthOfTextAtSize(generated,8),y:H-42,size:8,font:regular,color:muted});
    y=H-103;
    page.drawRectangle({x:M,y:y-headH,width:usable,height:headH,color:ink});
    let x=M;
    headerLines.forEach((lines,i)=>{lines.forEach((line,j)=>page.drawText(line,{x:x+pad,y:y-12-j*lineHeight,size,font:bold,color:white}));x+=widths[i];});
    y-=headH;
  }
  newPage();
  if(!rows.length){page.drawText("No hay registros para este reporte.",{x:M+pad,y:y-25,size:10,font:regular,color:muted});}
  for(let r=0;r<rows.length;r++){
    const lines=columns.map((c,i)=>wrapPdfText(exportDisplay(rows[r][i]??"",c),regular,size,widths[i]-2*pad));
    const max=Math.max(...lines.map(l=>l.length));
    let offset=0;
    while(offset<max){
      let capacity=Math.floor((y-bottom-10)/lineHeight);
      if(capacity<1||(offset===0&&max<=Math.floor((H-103-headH-bottom-10)/lineHeight)&&max>capacity)){newPage();capacity=Math.floor((y-bottom-10)/lineHeight);}
      const take=Math.min(capacity,max-offset),height=take*lineHeight+10;
      page.drawRectangle({x:M,y:y-height,width:usable,height,color:r%2===0?white:alternate});
      let x=M;
      lines.forEach((parts,i)=>{
        parts.slice(offset,offset+take).forEach((line,j)=>{
          const align=columns[i].kind==="money"||columns[i].kind==="number";
          page.drawText(line,{x:align?x+widths[i]-pad-regular.widthOfTextAtSize(line,size):x+pad,y:y-12-j*lineHeight,size,font:regular,color:ink});
        });x+=widths[i];
      });
      page.drawLine({start:{x:M,y:y-height},end:{x:W-M,y:y-height},thickness:.45,color:border});
      y-=height;offset+=take;
      if(offset<max)newPage();
    }
  }
  const pages=pdf.getPages();pages.forEach((p,i)=>{p.drawLine({start:{x:M,y:32},end:{x:W-M,y:32},color:border,thickness:.6});p.drawText("Documento de gestión interna",{x:M,y:19,size:8,font:regular,color:muted});const number=`Página ${i+1} de ${pages.length}`;p.drawText(number,{x:W-M-regular.widthOfTextAtSize(number,8),y:19,size:8,font:regular,color:muted});});
  return pdf.save();
}
