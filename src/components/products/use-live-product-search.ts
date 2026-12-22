"use client";
import { useEffect,useMemo,useState } from "react";
import type { ProductVisualRow } from "@/components/products/product-visual";
import { useSearchIndex } from "@/components/providers/search-index-provider";
import { rankProducts } from "@/modules/products/search";

export function useLiveProductSearch(query:string,enabled=true){
  const {products}=useSearchIndex();
  const term=query.trim();
  const [remote,setRemote]=useState<{query:string;rows:ProductVisualRow[];error?:boolean}|null>(null);
  const [retry,setRetry]=useState(0);
  const local=useMemo(()=>enabled&&term&&products?rankProducts(term,products.rows,30):[],[enabled,term,products]);
  const current=remote?.query===term?remote:null;
  const complete=products?.complete===true;
  const needsRemote=!complete||local.length===0;
  useEffect(()=>{
    if(!enabled||!term||!needsRemote)return;
    const controller=new AbortController();
    // Only large catalogs (or callers without a preloaded index) need a request.
    const timer=setTimeout(async()=>{
      try{
        const response=await fetch(`/api/products/search?q=${encodeURIComponent(term)}&limit=30&smart=1`,{signal:controller.signal,cache:"no-store"});
        if(!response.ok)throw new Error("search");
        const body=await response.json();
        if(!controller.signal.aborted)setRemote({query:term,rows:body.data??[]});
      }catch{if(!controller.signal.aborted)setRemote({query:term,rows:[],error:true});}
    },80);
    return()=>{clearTimeout(timer);controller.abort();};
  },[enabled,term,needsRemote,retry]);
  const rows:ProductVisualRow[]=!enabled||!term?[]:!needsRemote?local:current&&!current.error?current.rows:local;
  return {rows,loading:!!(enabled&&term&&needsRemote&&!current),error:!!(enabled&&term&&needsRemote&&current?.error),hasIndex:!!products,retry:()=>{setRemote(null);setRetry(n=>n+1);}};
}

// Local search is instantaneous; selection retrieves the current server values.
export async function resolveProduct(product:ProductVisualRow,hasIndex:boolean,signal?:AbortSignal):Promise<ProductVisualRow>{
  if(!hasIndex)return product;
  const response=await fetch(`/api/products/search?id=${encodeURIComponent(product.id)}`,{cache:"no-store",signal});
  if(!response.ok)throw new Error("No se pudo verificar el producto. Reintenta.");
  const body=await response.json();
  const row=body.data?.[0];
  if(!row||row.id!==product.id)throw new Error("El producto ya no está disponible.");
  return row;
}
