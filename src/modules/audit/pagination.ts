export const AUDIT_PAGE_SIZE=25;
export function auditPagination(requested: string | undefined, total: number) {
  const number=Number(requested);
  const totalPages=Math.max(1,Math.ceil(total/AUDIT_PAGE_SIZE));
  const page=Number.isFinite(number)?Math.min(totalPages,Math.max(1,Math.floor(number))):1;
  const skip=(page-1)*AUDIT_PAGE_SIZE;
  return {page,totalPages,skip,take:AUDIT_PAGE_SIZE,first:total?skip+1:0,last:Math.min(skip+AUDIT_PAGE_SIZE,total)};
}
export function auditPageLinks(page:number,totalPages:number) {
  return [...new Set([1,page-1,page,page+1,totalPages])].filter(p=>p>=1&&p<=totalPages).sort((a,b)=>a-b);
}
