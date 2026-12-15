import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateTime } from "@/lib/utils";
import { PasswordForm } from "@/components/password-form";
import { ProfileDetails } from "@/components/profile-details";
import { revokeSession } from "@/modules/auth/profile";
import { describeSession } from "@/modules/auth/session-display";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { KeyRound, Monitor, ShieldCheck, Smartphone, UserRound } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function Page() {
  const actor = await requireUser();
  const [profile, sessions] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: actor.id }, select: { createdAt: true, emailVerifiedAt: true } }),
    db.session.findMany({ where: { userId: actor.id, expiresAt: { gt: new Date() } }, select: { id: true, createdAt: true, userAgent: true, ip: true }, orderBy: { createdAt: "desc" } })
  ]);
  const ordered = [...sessions].sort((a, b) => Number(b.id === actor.sessionId) - Number(a.id === actor.sessionId));

  return (
    <div className="w-full min-w-0 space-y-6">
      <header className="panel-intro flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Perfil y seguridad</h1>
        <p className="text-sm text-muted-foreground">Administra tus datos personales, tu contraseña y los dispositivos conectados.</p>
      </div><div className="flex flex-wrap gap-2"><span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">{profile.emailVerifiedAt?"Correo verificado":"Correo pendiente de verificación"}</span><span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">{sessions.length} {sessions.length===1?"sesión activa":"sesiones activas"}</span></div></header>

      <div className="panel-stagger grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Card className="panel-surface min-w-0 rounded-2xl border shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><UserRound className="size-5 text-muted-foreground" />Información personal</CardTitle>
            <CardDescription>Personaliza tu cuenta y tu foto de perfil.</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileDetails profile={{ id: actor.id, name: actor.name, email: actor.email, imageUrl: actor.imageUrl, roles: actor.roles, verified: !!profile.emailVerifiedAt, joined: new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", dateStyle: "medium" }).format(profile.createdAt) }} />
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-5"><Card className="panel-surface min-w-0 rounded-2xl border shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><KeyRound className="size-5 text-muted-foreground" />Contraseña</CardTitle>
            <CardDescription>Al cambiarla, se cerrarán todas las sesiones activas de tu cuenta.</CardDescription>
          </CardHeader>
          <CardContent><PasswordForm /></CardContent>
        </Card>

      <Card className="panel-surface min-w-0 rounded-2xl border shadow-sm">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="size-5 text-muted-foreground" />Sesiones activas</CardTitle>
            <span className="text-xs tabular-nums text-muted-foreground">{sessions.length} {sessions.length === 1 ? "sesión" : "sesiones"}</span>
          </div>
          <CardDescription>Revisa los dispositivos con acceso vigente y cierra las sesiones que no reconozcas.</CardDescription>
        </CardHeader>
        <CardContent>
          {ordered.length ? (
            <ul className="divide-y divide-border">
              {ordered.map(session => {
                const info = describeSession(session.userAgent);
                const current = session.id === actor.sessionId;
                const Device = info.mobile ? Smartphone : Monitor;
                return (
                  <li key={session.id} className="flex flex-wrap items-center gap-3 py-3.5 first:pt-0 last:pb-0">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted/60"><Device className="size-5 text-muted-foreground" aria-hidden="true" /></div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{info.device} · {info.browser}</p>
                        {current && <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">Sesión actual</span>}
                      </div>
                      <p className="break-words text-xs text-muted-foreground">Inicio: {dateTime(session.createdAt)}{session.ip ? ` · IP: ${session.ip}` : ""}</p>
                    </div>
                    <form action={revokeSession} className="shrink-0">
                      <input type="hidden" name="sessionId" value={session.id} />
                      <Button variant="outline" size="sm">Cerrar sesión</Button>
                    </form>
                  </li>
                );
              })}
            </ul>
          ) : <p className="py-6 text-center text-sm text-muted-foreground">No hay sesiones activas.</p>}
        </CardContent>
      </Card></div></div>
    </div>
  );
}
