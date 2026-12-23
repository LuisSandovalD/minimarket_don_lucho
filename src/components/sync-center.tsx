"use client";

import {useEffect,useState} from "react";
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {RefreshCw,Wifi,WifiOff} from "lucide-react";
import {toast} from "sonner";

type SyncStatus={linked:boolean;running:boolean;cloudConnected:boolean;localConnected:boolean;postgres?:string;device:string|null;pendingUpload:number;pendingApply:number;conflicts:number;lastSync:string|null;lastError:string|null;history:{at:string,message:string}[]};
type DesktopSyncApi={sync:{getStatus:()=>Promise<SyncStatus>;link:(code:string)=>Promise<SyncStatus>;syncNow:()=>Promise<SyncStatus>;onStatus:(listener:(status:SyncStatus)=>void)=>()=>void}};
type DesktopApi={mdlDesktop?:DesktopSyncApi};

const empty:SyncStatus={linked:false,running:false,cloudConnected:false,localConnected:false,device:null,pendingUpload:0,pendingApply:0,conflicts:0,lastSync:null,lastError:null,history:[]};

export function SyncCenter(){
  const [status,setStatus]=useState<SyncStatus>(empty);
  const [code,setCode]=useState("");
  const [checking,setChecking]=useState(false);
  useEffect(()=>{
    const api=(window as unknown as DesktopApi).mdlDesktop?.sync;
    if(!api)return;
    void api.getStatus().then(setStatus);
    return api.onStatus(setStatus);
  },[]);
  const api=(typeof window==="undefined"?undefined:(window as unknown as DesktopApi).mdlDesktop?.sync);
  async function syncNow(){
    if(!api){toast.error("La sincronización automática está disponible en la aplicación de escritorio.");return;}
    setChecking(true);
    try{
      const next=await api.syncNow();setStatus(next);
      toast.success(next.lastError?"La sincronización terminó con errores.":"Sincronización completada.");
    }catch(error){toast.error(error instanceof Error?error.message:"No se pudo sincronizar.");}
    finally{setChecking(false);}
  }
  async function link(){
    if(!api)return;
    setChecking(true);
    try{setStatus(await api.link(code));toast.success("Dispositivo vinculado.");}
    catch(error){toast.error(error instanceof Error?error.message:"No se pudo vincular el dispositivo.");}
    finally{setChecking(false);}
  }
  const cloud=status.cloudConnected?"Nube conectada":"Nube no disponible";
  return (
    <Card className="panel-surface w-full rounded-2xl border shadow-sm">
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div><CardTitle>Centro de sincronización</CardTitle><CardDescription>Estado real de PostgreSQL local y de la nube central.</CardDescription></div>
        <Button type="button" variant="outline" size="sm" disabled={checking||status.running} onClick={()=>void syncNow()}><RefreshCw className={`mr-2 size-4 ${status.running?"animate-spin":""}`}/>Sincronizar ahora</Button>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border p-3"><div className="flex items-center gap-2 text-sm font-medium">{status.cloudConnected?<Wifi className="size-4"/>:<WifiOff className="size-4"/>}{cloud}</div><p className="mt-1 text-xs text-muted-foreground">Última sincronización: {status.lastSync?new Date(status.lastSync).toLocaleString("es-PE"): "Nunca"}</p></div>
        <div className="rounded-lg border p-3"><p className="text-sm font-medium">PostgreSQL local</p><Badge variant="secondary" className="mt-2">{status.postgres|| (status.localConnected?"Conectado":"Sin conexión")}</Badge></div>
        <div className="rounded-lg border p-3"><p className="text-sm font-medium">Dispositivo vinculado</p><p className="mt-1 break-all text-xs text-muted-foreground">{status.device||"No vinculado"}</p></div>
        <div className="rounded-lg border p-3"><p className="text-sm font-medium">Operaciones pendientes</p><p className="mt-1 text-sm">Subir: {status.pendingUpload} · Aplicar: {status.pendingApply} · Conflictos: {status.conflicts}</p></div>
        {!status.linked&&<div className="flex gap-2 md:col-span-2"><Input inputMode="numeric" maxLength={8} value={code} onChange={event=>setCode(event.target.value)} placeholder="Código de vinculación de 8 dígitos"/><Button disabled={checking||code.length!==8} onClick={()=>void link()}>Vincular</Button></div>}
        {status.lastError&&<div className="md:col-span-2 rounded-lg border border-destructive/30 p-3"><p className="text-sm font-medium text-destructive">Último error</p><p className="mt-1 text-xs">{status.lastError}</p></div>}
        {status.history.length>0&&<div className="md:col-span-2 rounded-lg border p-3"><p className="text-sm font-medium">Historial de errores</p>{status.history.slice(0,5).map((item,index)=><p key={`${item.at}-${index}`} className="mt-1 text-xs text-muted-foreground">{new Date(item.at).toLocaleString("es-PE")}: {item.message}</p>)}</div>}
      </CardContent>
    </Card>
  );
}
