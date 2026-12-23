"use client";

import {useEffect,useState} from "react";
import {Cloud,CloudOff,RefreshCw} from "lucide-react";
import {Button} from "@/components/ui/button";

type SyncStatus={linked:boolean;needsRelink?:boolean;cloudConnected:boolean;running:boolean;pendingUpload:number};
type SyncApi={getStatus:()=>Promise<SyncStatus>;syncNow:()=>Promise<SyncStatus>;onStatus:(listener:(status:SyncStatus)=>void)=>()=>void};
type DesktopApi={mdlDesktop?:{sync?:SyncApi}};

export function DesktopSyncButton(){
  const [status,setStatus]=useState<SyncStatus|null>(null);
  useEffect(()=>{
    const api=(window as unknown as DesktopApi).mdlDesktop?.sync;
    if(!api)return;
    void api.getStatus().then(setStatus);
    return api.onStatus(setStatus);
  },[]);
  const api=(typeof window==="undefined"?undefined:(window as unknown as DesktopApi).mdlDesktop?.sync);
  if(!api||!status)return null;
  const Icon=status.cloudConnected?Cloud:CloudOff;
  return (
    <div className="flex items-center gap-1">
      <Icon className={`size-4 ${status.cloudConnected?"text-emerald-500":"text-muted-foreground"}`}/>
      {status.pendingUpload>0&&<span className="text-xs tabular-nums">{status.pendingUpload}</span>}
      <Button type="button" variant="ghost" size="icon" disabled={status.running||!status.linked||status.needsRelink} title="Sincronizar ahora" onClick={()=>void api.syncNow().catch(()=>undefined)}><RefreshCw className={`size-4 ${status.running?"animate-spin":""}`}/></Button>
    </div>
  );
}
