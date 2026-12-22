"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { countPendingOperations } from "@/lib/pwa-offline";
import { RefreshCw, Wifi, WifiOff } from "lucide-react";

type ApiState = "checking" | "reachable" | "unreachable";

export function SyncCenter() {
  const [apiState, setApiState] = useState<ApiState>("checking");
  const [pending, setPending] = useState<number | null>(null);
  const [persistent, setPersistent] = useState<string>("No verificado");
  const [lastCheck, setLastCheck] = useState<string>("Sin comprobación");

  async function refresh() {
    setApiState("checking");
    try {
      const response = await fetch("/manifest.webmanifest", { cache: "no-store" });
      setApiState(response.ok ? "reachable" : "unreachable");
    } catch {
      setApiState("unreachable");
    }
    setPending(await countPendingOperations());
    setLastCheck(new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short" }).format(new Date()));
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    const events = ["online", "offline"];
    events.forEach(event => window.addEventListener(event, refresh));
    return () => {
      window.clearTimeout(timer);
      events.forEach(event => window.removeEventListener(event, refresh));
    };
  }, []);

  useEffect(() => {
    void (async () => {
      if (!navigator.storage?.persisted) {
        setPersistent("API no disponible");
        return;
      }
      setPersistent(await navigator.storage.persisted() ? "Persistente" : "No persistente");
    })();
  }, []);

  const apiLabel = apiState === "checking" ? "Comprobando" : apiState === "reachable" ? "API alcanzable" : "Sin conexión o API no alcanzable";

  return (
    <Card className="panel-surface w-full rounded-2xl border shadow-sm">
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Centro de sincronización</CardTitle>
          <CardDescription>Estado real de conectividad y almacenamiento local.</CardDescription>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}><RefreshCw className="mr-2 size-4" />Comprobar</Button>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border p-3"><div className="flex items-center gap-2 text-sm font-medium">{apiState === "reachable" ? <Wifi className="size-4" /> : <WifiOff className="size-4" />}{apiLabel}</div><p className="mt-1 text-xs text-muted-foreground">Última comprobación: {lastCheck}</p></div>
        <div className="rounded-lg border p-3"><p className="text-sm font-medium">Operaciones locales pendientes</p><p className="mt-1 text-2xl font-semibold">{pending ?? "—"}</p></div>
        <div className="rounded-lg border p-3"><p className="text-sm font-medium">Almacenamiento persistente</p><Badge variant="secondary" className="mt-2">{persistent}</Badge></div>
        <div className="rounded-lg border p-3"><p className="text-sm font-medium">Conectividad del navegador</p><Badge variant="secondary" className="mt-2">{typeof navigator !== "undefined" && navigator.onLine ? "Internet reportado" : "Sin Internet reportado"}</Badge></div>
      </CardContent>
    </Card>
  );
}
