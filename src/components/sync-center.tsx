"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Copy, KeyRound, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";

type SyncStatus = {
  linked: boolean;
  ownerEmail?: string;
  needsRelink?: boolean;
  syncNotice?: string | null;
  running: boolean;
  cloudConnected: boolean;
  localConnected: boolean;
  postgres?: string;
  device: string | null;
  pendingUpload: number;
  pendingApply: number;
  conflicts: number;
  lastSync: string | null;
  lastError: string | null;
  history: { at: string; message: string }[];
};
type SyncApi = {
  getStatus: () => Promise<SyncStatus | null>;
  link: (code: string) => Promise<SyncStatus>;
  syncNow: () => Promise<SyncStatus>;
  onStatus: (listener: (status: SyncStatus) => void) => () => void;
};
type DesktopApi = { mdlDesktop?: { sync?: SyncApi } };
type Pairing = { code: string; expiresAt: string };

function getDesktopSyncApi() {
  return (window as unknown as DesktopApi).mdlDesktop?.sync;
}

function WebSyncCenter({ canManageDevices, accountEmail }: { canManageDevices: boolean; accountEmail?: string }) {
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (!pairing) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, Date.parse(pairing.expiresAt) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [pairing]);

  async function generateCode() {
    if (busy || !canManageDevices) return;
    setBusy(true);
    setError(null);
    setPairing(null);
    setExpired(false);
    try {
      const response = await fetch("/api/v1/sync/pairing", { method: "POST", credentials: "same-origin", cache: "no-store" });
      const result = await response.json().catch(() => null) as { success?: boolean; message?: string; data?: Pairing } | null;
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || `No se pudo generar el código (HTTP ${response.status}).`);
      }
      const data = result.data;
      if (!data || typeof data.code !== "string" || !/^\d{8}$/.test(data.code) || !Number.isFinite(Date.parse(data.expiresAt)) || Date.parse(data.expiresAt) <= Date.now()) {
        throw new Error("El servidor no devolvió un código de vinculación válido.");
      }
      setPairing(data);
      toast.success("Código de vinculación generado.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "No se pudo generar el código.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    if (!pairing || expired || Date.parse(pairing.expiresAt) <= Date.now()) return;
    try {
      await navigator.clipboard.writeText(pairing.code);
      toast.success("Código copiado.");
    } catch {
      toast.error("No se pudo copiar automáticamente. Selecciona el código y cópialo manualmente.");
    }
  }

  return (
    <Card className="panel-surface w-full rounded-2xl border shadow-sm">
      <CardHeader>
        <CardTitle>Vinculación de dispositivos</CardTitle>
        <CardDescription>Autoriza una aplicación de escritorio para comunicarse con el servidor central.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {canManageDevices ? <>
          <p className="text-sm text-muted-foreground">Genera un código de un solo uso, válido durante 10 minutos. El correo del administrador inicial del escritorio debe coincidir con tu cuenta web. Introdúcelo en Configuración → Centro de sincronización de la aplicación de escritorio.</p>
          {accountEmail && <p className="text-sm">Cuenta autorizada: <strong>{accountEmail}</strong></p>}
          <Button type="button" className="w-fit" disabled={busy} onClick={() => void generateCode()}>
            <KeyRound className="mr-2 size-4" />{busy ? "Generando…" : "Generar código de vinculación"}
          </Button>
          {pairing && (expired ? <p role="status" className="text-sm text-destructive">El código venció. Genera uno nuevo.</p> : (
            <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <p className="text-sm font-medium">Código de vinculación de 8 dígitos</p>
                <p role="status" className="my-2 select-all font-mono text-2xl font-semibold tracking-widest tabular-nums">{pairing.code}</p>
                <p className="text-xs text-muted-foreground">Vence: {new Date(pairing.expiresAt).toLocaleString("es-PE", { timeZone: "America/Lima" })} (hora de Lima).</p>
              </div>
              <Button type="button" variant="outline" onClick={() => void copyCode()}><Copy className="mr-2 size-4" />Copiar código</Button>
            </div>
          ))}
          {error && <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
        </> : <p className="text-sm text-muted-foreground">No tienes permiso para generar códigos de vinculación. Solicítalo a un administrador.</p>}
      </CardContent>
    </Card>
  );
}

function DesktopSyncCenter({ canManageDevices, canSync }: { canManageDevices: boolean; canSync: boolean }) {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [bridgeError, setBridgeError] = useState<string | null>(null);

  useEffect(() => {
    const api = getDesktopSyncApi();
    let active = true;
    let receivedStatus = false;
    const unsubscribe = api?.onStatus(next => {
      if (active) {
        receivedStatus = true;
        setStatus(next);
        setBridgeError(null);
      }
    });
    void Promise.resolve().then(async () => {
      if (!api) throw new Error("La comunicación con Electron no está disponible. Abre la aplicación de escritorio instalada.");
      const next = await api.getStatus();
      if (!next) throw new Error("No se pudo consultar el estado del dispositivo.");
      if (active && !receivedStatus) setStatus(next);
    }).catch((cause: unknown) => {
      if (active && !receivedStatus) setBridgeError(cause instanceof Error ? cause.message : "No se pudo consultar el estado del dispositivo.");
    });
    return () => { active = false; unsubscribe?.(); };
  }, []);

  async function syncNow() {
    const api = getDesktopSyncApi();
    if (!api || !canSync || !status?.linked || status.needsRelink || checking || status.running) return;
    setChecking(true);
    try {
      const next = await api.syncNow();
      setStatus(next);
      if (!next.cloudConnected || next.lastError) toast.error(next.lastError || "No se pudo contactar con la nube.");
      else toast.success("Comunicación con la nube comprobada.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo sincronizar."); }
    finally { setChecking(false); }
  }

  async function link() {
    const api = getDesktopSyncApi();
    if (!api || !canManageDevices || !status || (status.linked && !status.needsRelink) || checking || !/^\d{8}$/.test(code)) return;
    setChecking(true);
    try {
      const next = await api.link(code);
      setStatus(next);
      if (!next.linked) {
        toast.error(next.lastError || "No se pudo vincular el dispositivo.");
      } else {
        setCode("");
        if (!next.cloudConnected || next.lastError) toast.error(next.lastError || "Dispositivo vinculado, pero la nube no está disponible.");
        else toast.success("Dispositivo vinculado.");
      }
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo vincular el dispositivo."); }
    finally { setChecking(false); }
  }

  return (
    <Card className="panel-surface w-full rounded-2xl border shadow-sm">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-4">
        <div><CardTitle>Centro de sincronización</CardTitle><CardDescription>Estado de PostgreSQL local y de la nube central.</CardDescription></div>
        <Button type="button" variant="outline" size="sm" disabled={!canSync || checking || !status?.linked || status.needsRelink || status.running} onClick={() => void syncNow()}><RefreshCw className={`mr-2 size-4 ${status?.running ? "animate-spin" : ""}`} />Sincronizar ahora</Button>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-2">
        {bridgeError ? <p role="alert" className="text-sm text-destructive md:col-span-2">{bridgeError}</p> : !status ? <p role="status" className="text-sm text-muted-foreground md:col-span-2">Consultando el estado del dispositivo…</p> : <>
          <div className="rounded-lg border p-3"><div className="flex items-center gap-2 text-sm font-medium">{status.cloudConnected ? <Wifi className="size-4" /> : <WifiOff className="size-4" />}{status.cloudConnected ? "Nube conectada" : status.needsRelink ? "Vinculación requerida" : status.linked ? "Nube no disponible" : "Pendiente de vinculación"}</div><p className="mt-1 text-xs text-muted-foreground">Última sincronización: {status.lastSync ? new Date(status.lastSync).toLocaleString("es-PE") : "Nunca"}</p></div>
          <div className="rounded-lg border p-3"><p className="text-sm font-medium">PostgreSQL local</p><Badge variant="secondary" className="mt-2">{status.postgres || (status.localConnected ? "Conectado" : "Sin conexión")}</Badge></div>
          <div className="rounded-lg border p-3"><p className="text-sm font-medium">Dispositivo vinculado</p><p className="mt-1 break-all text-xs text-muted-foreground">{status.device || "No vinculado"}</p></div>
          <div className="rounded-lg border p-3"><p className="text-sm font-medium">Operaciones pendientes</p><p className="mt-1 text-sm">Subir: {status.pendingUpload} · Cambios registrados: {status.pendingApply} · Conflictos: {status.conflicts}</p></div>
          {status.ownerEmail && <p className="text-sm md:col-span-2">Administrador inicial: <strong>{status.ownerEmail}</strong></p>}
          {(!status.linked || status.needsRelink) && canManageDevices && <div className="grid gap-2 md:col-span-2">
            <label htmlFor="desktop-pairing-code" className="text-sm font-medium">Código de vinculación de 8 dígitos</label>
            <p className="text-xs text-muted-foreground">Obtén el código en Configuración → Vinculación de dispositivos de la versión web, iniciando sesión con el mismo correo del administrador inicial.</p>
            <div className="flex flex-wrap gap-2">
              <Input id="desktop-pairing-code" className="min-w-40 flex-1" inputMode="numeric" autoComplete="off" maxLength={8} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="00000000" disabled={checking} />
              <Button type="button" disabled={checking || !/^\d{8}$/.test(code)} onClick={() => void link()}>{checking ? "Vinculando…" : status.needsRelink ? "Volver a vincular" : "Vincular"}</Button>
            </div>
          </div>}
          {(!status.linked || status.needsRelink) && !canManageDevices && <p className="text-sm text-muted-foreground md:col-span-2">Solo el administrador inicial puede vincular este equipo.</p>}
          {status.syncNotice && <p role="status" className="rounded-lg border p-3 text-sm text-muted-foreground md:col-span-2">{status.syncNotice}</p>}
          {status.lastError && <div className="rounded-lg border border-destructive/30 p-3 md:col-span-2"><p className="text-sm font-medium text-destructive">Último error</p><p className="mt-1 text-xs">{status.lastError}</p></div>}
          {status.history.length > 0 && <div className="rounded-lg border p-3 md:col-span-2"><p className="text-sm font-medium">Historial de errores</p>{status.history.slice(0, 5).map((item, index) => <p key={`${item.at}-${index}`} className="mt-1 text-xs text-muted-foreground">{new Date(item.at).toLocaleString("es-PE")}: {item.message}</p>)}</div>}
        </>}
      </CardContent>
    </Card>
  );
}

export function SyncCenter({ desktop, canManageDevices, canSync = canManageDevices, accountEmail }: { desktop: boolean; canManageDevices: boolean; canSync?: boolean; accountEmail?: string }) {
  return desktop ? <DesktopSyncCenter canManageDevices={canManageDevices} canSync={canSync} /> : <WebSyncCenter canManageDevices={canManageDevices} accountEmail={accountEmail} />;
}
