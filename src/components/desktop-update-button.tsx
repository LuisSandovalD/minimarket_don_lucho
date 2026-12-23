"use client";

import {useEffect,useState} from "react";
import {Download,RefreshCw} from "lucide-react";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";

type UpdateStatus={
  available:string|null;
  downloaded:boolean;
  downloading:boolean;
  postponed:boolean;
  checking:boolean;
  progress:{percent:number}|null;
};
type DesktopApi={mdlDesktop?:{update:{getStatus:()=>Promise<UpdateStatus>;check:()=>Promise<UpdateStatus>;download:()=>Promise<UpdateStatus>;postpone:()=>Promise<UpdateStatus>;install:()=>Promise<UpdateStatus>;onStatus:(listener:(status:UpdateStatus)=>void)=>()=>void}}};

export function DesktopUpdateButton(){
  const [status,setStatus]=useState<UpdateStatus|null>(null);
  useEffect(()=>{
    const api=(window as unknown as DesktopApi).mdlDesktop;
    if(!api)return;
    void api.update.getStatus().then(setStatus);
    return api.update.onStatus(setStatus);
  },[]);
  const api=(typeof window==="undefined"?undefined:(window as unknown as DesktopApi).mdlDesktop);
  if(!api||!status?.available)return null;
  const download=async()=>{
    toast.info("Descargando actualización");
    setStatus(await api.update.download());
  };
  const install=()=>{
    if(window.confirm("¿Instalar la actualización ahora y reiniciar el aplicativo?"))void api.update.install();
  };
  if(status.postponed)return (
    <Button size="sm" variant="outline" onClick={download}><RefreshCw className="size-4"/>Retomar actualización</Button>
  );
  return (
    <div className="flex items-center gap-2">
      {status.downloading&&<span className="text-xs tabular-nums">{Math.round(status.progress?.percent||0)}%</span>}
      {status.downloaded?
        <Button size="sm" variant="outline" onClick={install}><RefreshCw className="size-4"/>Instalar y reiniciar</Button>:
        <Button size="sm" variant="outline" disabled={status.downloading} onClick={status.downloading?undefined:download}>
          <Download className="size-4"/>{status.downloading?"Descargando":"Actualizar"}
        </Button>}
      {status.downloading&&<Button size="sm" variant="ghost" onClick={()=>void api.update.postpone()}>Posponer</Button>}
    </div>
  );
}
