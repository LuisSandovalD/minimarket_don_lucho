import type { CustomerOption } from "@/components/customers/customer-picker";
const normalize=(value:string)=>value.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
export function rankCustomers(query:string,customers:CustomerOption[],limit=30){
  const term=normalize(query);
  if(!term)return [];
  const terms=term.split(" ");
  return customers.flatMap(customer=>{
    const name=normalize(customer.name),docs=[customer.dni??"",customer.ruc??""];
    const score=docs.some(doc=>doc===term)?1000:name===term?500:docs.some(doc=>doc.startsWith(term)&&doc.length>0)?400:name.startsWith(term)?300:name.includes(term)?200:terms.every(t=>name.includes(t)||docs.some(doc=>doc.startsWith(t)))?100:0;
    return score?[{customer,score}]:[];
  }).sort((a,b)=>b.score-a.score||a.customer.name.localeCompare(b.customer.name,"es")||a.customer.id.localeCompare(b.customer.id)).slice(0,limit).map(item=>item.customer);
}
