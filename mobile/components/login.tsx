import { useEffect, useState } from "react";
import { Loader2, LogIn, Server } from "lucide-react";
import { login } from "../platform/api";
import { serverStore } from "../platform/store";
import type { MobileSession } from "../types";
import { ThemeToggle } from "@/components/providers/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function MobileLogin({ onLogin }: { onLogin: (session: MobileSession) => Promise<void> }) {
  const [server, setServer] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { void serverStore.get().then(setServer); }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const session = await login(server, String(form.get("email") ?? ""), String(form.get("password") ?? ""));
      await onLogin(session);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo iniciar sesión.");
    } finally { setPending(false); }
  }

  return <main className="min-h-svh bg-background text-foreground">
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1.25fr)_minmax(420px,.75fr)]">
      <section className="relative hidden overflow-hidden lg:block">
        <img src="/images/auth-minimarket.jpg" alt="Minimarket Don Lucho" className="absolute inset-0 size-full object-cover object-center" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/5" />
        <div className="absolute inset-x-0 bottom-0 z-10 p-10 xl:p-14 2xl:p-16"><div className="max-w-2xl">
          <p className="mb-4 text-xs font-medium uppercase tracking-[.22em] text-white/55">Sistema de gestión comercial</p>
          <h1 className="max-w-xl text-4xl font-semibold leading-[1.05] tracking-[-.035em] text-white xl:text-5xl 2xl:text-6xl">Tu minimarket, ordenado y bajo control.</h1>
          <p className="mt-5 max-w-lg text-sm leading-6 text-white/65 xl:text-base">Ventas, inventario, caja, compras, clientes, fiados y reportes desde una sola plataforma.</p>
        </div></div>
      </section>
      <section className="relative flex min-h-svh flex-col">
        <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6"><ThemeToggle /></div>
        <div className="flex flex-1 items-center justify-center px-5 py-12 sm:px-8 lg:px-12"><div className="w-full max-w-sm">
          <div className="mb-8 flex justify-center"><img src="/images/logo.png" alt="Logo Minimarket Don Lucho" className="size-24 object-contain" /></div>
          <form onSubmit={submit} className="w-full space-y-5">
            <div className="text-center"><h2 className="text-2xl font-semibold tracking-tight">Iniciar sesión</h2><p className="mt-1 text-sm text-muted-foreground">Ingresa tus credenciales para continuar.</p></div>
            <div className="space-y-2"><Label htmlFor="email">Correo</Label><Input id="email" name="email" type="email" autoComplete="email" placeholder="correo@ejemplo.com" required disabled={pending} className="h-11 border-0 bg-muted/40 shadow-sm" /></div>
            <div className="space-y-2"><Label htmlFor="password">Contraseña</Label><Input id="password" name="password" type="password" autoComplete="current-password" placeholder="••••••••" required disabled={pending} className="h-11 border-0 bg-muted/40 shadow-sm" /></div>
            <div className="space-y-2"><Label htmlFor="server" className="flex items-center gap-2"><Server className="size-3.5" />Servidor de la empresa</Label><Input id="server" value={server} onChange={event => setServer(event.target.value)} type="url" inputMode="url" autoCapitalize="none" placeholder="https://servidor.ejemplo.com" required disabled={pending} className="h-11 border-0 bg-muted/40 shadow-sm" /><p className="text-xs text-muted-foreground">Se utiliza la API de tu propia instalación; los datos se guardan también en el teléfono.</p></div>
            {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={pending || !server}>{pending ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}{pending ? "Ingresando..." : "Ingresar"}</Button>
          </form>
        </div></div>
        <div className="px-5 pb-5 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} Minimarket Don Lucho</div>
      </section>
    </div>
  </main>;
}
