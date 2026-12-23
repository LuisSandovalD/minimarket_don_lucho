"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

const readOnlyViews = new Set(["/dashboard","/products","/inventory","/sales","/customers","/credits","/purchases","/cash","/expenses","/finance","/reports","/audit"]);
type Bridge = { mdlDesktop?: { sync?: { onStatus: (listener: (status: {dataChangedAt?:number})=>void)=>()=>void } } };

export function ReplicaRefresh() {
  const path=usePathname();
  const router=useRouter();
  const lastChange=useRef(0);
  useEffect(()=>{
    const api=(window as unknown as Bridge).mdlDesktop?.sync;
    // Don't refresh edit or POS/wizard pages while an operator is entering data.
    if(!readOnlyViews.has(path))return;
    const reload=()=>{if(document.visibilityState==="visible")router.refresh();};
    if(api) return api.onStatus(status=>{
      if(status.dataChangedAt && status.dataChangedAt>lastChange.current){
        lastChange.current=status.dataChangedAt;
        reload();
      }
    });
    const timer=window.setInterval(reload,45_000);
    document.addEventListener("visibilitychange",reload);
    return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",reload);};
  },[path,router]);
  return null;
}
