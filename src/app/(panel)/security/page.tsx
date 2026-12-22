import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { desktopMode } from "@/lib/private-access";
import { ModuleHeader } from "@/components/panel/module-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck } from "lucide-react";

const formatDate = (date: Date | null) => date ? new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima" }).format(date) : "Sin registro";

export default async function SecurityPage() {
  const actor = await requirePermission("settings.view");
  if (!actor.roles.includes("ADMINISTRADOR")) throw new AppError("FORBIDDEN", "Solo el administrador puede acceder al centro de seguridad.", 403);

  const [lastBackup, failedAttempts, blockedUsers] = await Promise.all([
    db.auditLog.findFirst({ where: { action: "EXPORT", module: "settings", resource: "Backup" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    // El indicador de auditoría requiere la hora actual del servidor.
    // eslint-disable-next-line react-hooks/purity
    db.auditLog.count({ where: { action: "LOGIN_FAILED", createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } } }),
    db.user.count({ where: { lockedUntil: { gt: new Date() }, deletedAt: null } })
  ]);

  const desktop = desktopMode();
  const integrity = process.env.MDL_INTEGRITY_STATUS;
  const integrityLabel = integrity === "verified" ? "Verificada" : desktop ? "Sin firma criptográfica disponible" : "Solo aplica al escritorio";
  const mfaLabel = "No configurado";

  const items = [
    { title: "Último respaldo registrado", value: formatDate(lastBackup?.createdAt ?? null), detail: "Basado en eventos de auditoría reales." },
    { title: "Intentos fallidos (30 días)", value: String(failedAttempts), detail: "Eventos LOGIN_FAILED registrados." },
    { title: "Usuarios bloqueados", value: String(blockedUsers), detail: "Cuentas con bloqueo temporal vigente." },
    { title: "Autenticación multifactor", value: mfaLabel, detail: "No hay MFA activo registrado por el sistema." },
    { title: "Integridad del aplicativo", value: integrityLabel, detail: desktop ? "Resultado de la verificación instalada." : "La interfaz web no usa este mecanismo." },
    { title: "Firma digital", value: "No verificable", detail: "Se requiere certificado Authenticode configurado en la compilación." }
  ];

  return (
    <div className="module-page">
      <ModuleHeader title="Seguridad" description="Indicadores reales del estado de seguridad del sistema." icon={ShieldCheck} actions={<Badge variant="secondary">Administrador</Badge>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map(item => (
          <Card key={item.title} className="panel-surface rounded-2xl border shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">{item.title}</CardTitle>
              <CardDescription>{item.detail}</CardDescription>
            </CardHeader>
            <CardContent><p className="text-xl font-semibold">{item.value}</p></CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
