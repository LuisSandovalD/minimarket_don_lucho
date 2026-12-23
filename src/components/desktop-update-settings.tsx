"use client";

import {useEffect,useState} from "react";
import {Button} from "@/components/ui/button";
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from "@/components/ui/card";
import {toast} from "sonner";

type UpdateStatus={available:string|null;downloaded:boolean;downloading:boolean;progress:{percent:number}|null};
type UpdateApi={getVersion:()=>Promise<string>;getStatus:()=>Promise<UpdateStatus>;check:()=>Promise<UpdateStatus>;download:()=>Promise<UpdateStatus>;postpone:()=>Promise<UpdateStatus>;install:()=>Promise<UpdateStatus>;onStatus:(listener:(status:UpdateStatus)=>void)=>()=>void};

export function DesktopUpdateSettings(){
  const [version,setVersion]=useState("—");
  const [status,setStatus]=useState<UpdateStatus|null>(null);
  const [lastCheck,setLastCheck]=useState("Nunca");
  useEffect(()=>{
    const api=(window as unknown as {mdlDesktop?:{update:UpdateApi}}).mdlDesktop?.update;
    if(!api)return;
    void api.getVersion().then(setVersion);
    void api.getStatus().then(setStatus);
    return api.onStatus(setStatus);
  },[]);
  const api=(typeof window==="undefined"?undefined:(window as unknown as {mdlDesktop?:{update:UpdateApi}}).mdlDesktop?.update);
  if(!api)return <Card><CardHeader><CardTitle>Actualizaciones</CardTitle><CardDescription>Las actualizaciones reales requieren una aplicación empaquetada.</CardDescription></CardHeader></Card>;
  async function check(){try{setStatus(await api!.check());setLastCheck(new Date().toLocaleString("es-PE"));}catch{toast.error("No se pudo comprobar actualizaciones.");}}
  async function download(){try{setStatus(await api!.download());}catch{toast.error("No se pudo descargar la actualización.");}}
  return (
    <Card>
      <CardHeader><CardTitle>Actualizaciones</CardTitle><CardDescription>Versión instalada: {version}</CardDescription></CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2"><Button variant="outline" onClick={()=>void check()}>Buscar actualizaciones</Button>{status?.available&&<Button onClick={status.downloaded?()=>void api!.install():()=>void download()}>{status.downloaded?"Instalar y reiniciar":"Actualizar aplicativo"}</Button>}</div>
        <p className="text-sm">Última comprobación: {lastCheck}</p>
        <p className="text-sm">Versión disponible: {status?.available||"No disponible"}</p>
        {status?.downloading&&<div className="space-y-2"><p className="text-sm">Descarga: {Math.round(status.progress?.percent||0)}%</p><div className="h-2 rounded bg-muted"><div className="h-2 rounded bg-primary" style={{width:`${status.progress?.percent||0}%`}}/></div><Button variant="ghost" onClick={()=>void api!.postpone()}>Posponer</Button></div>}
      </CardContent>
    </Card>
  );
}
