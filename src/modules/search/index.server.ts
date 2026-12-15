import "server-only";
import { db } from "@/lib/db";
import { customerSearchSelect, presentCustomer } from "@/modules/customers/search";
import type { CommercialSearchIndex } from "./index-types";

export const SEARCH_INDEX_LIMIT=3000;

// These loaders run only on authenticated commercial pages. No public or persistent cache.
export async function loadCommercialSearchIndex(includeCustomers:boolean):Promise<CommercialSearchIndex>{
  const [products,customers]=await Promise.all([
    db.product.findMany({where:{active:true,deletedAt:null},orderBy:[{name:"asc"},{id:"asc"}],take:SEARCH_INDEX_LIMIT+1,select:{
      id:true,sku:true,name:true,shortName:true,salePrice:true,stock:true,allowsDecimals:true,tracksExpiration:true,imageUrl:true,
      unitOfMeasure:{select:{symbol:true}},barcodes:{select:{code:true,primary:true}}
    }}),
    includeCustomers?db.customer.findMany({where:{active:true,deletedAt:null},select:customerSearchSelect,orderBy:[{general:"desc"},{firstName:"asc"},{lastName:"asc"},{id:"asc"}],take:SEARCH_INDEX_LIMIT+1}):Promise.resolve(null)
  ]);
  return {
    products:{complete:products.length<=SEARCH_INDEX_LIMIT,rows:products.slice(0,SEARCH_INDEX_LIMIT).map(p=>({
      id:p.id,sku:p.sku,name:p.name,shortName:p.shortName,price:p.salePrice.toString(),stock:p.stock.toString(),unit:p.unitOfMeasure.symbol,
      allowsDecimals:p.allowsDecimals,tracksExpiration:p.tracksExpiration,imageUrl:p.imageUrl,code:p.barcodes.find(b=>b.primary)?.code??null,barcodes:p.barcodes.map(b=>({code:b.code}))
    }))},
    ...(customers?{customers:{complete:customers.length<=SEARCH_INDEX_LIMIT,rows:customers.slice(0,SEARCH_INDEX_LIMIT).map(presentCustomer)}}:{})
  };
}
