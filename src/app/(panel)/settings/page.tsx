import { ModuleHeader } from "@/components/panel/module-header";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { SettingsForm } from "@/components/settings/settings-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Settings2, ShieldCheck } from "lucide-react";
import { SyncCenter } from "@/components/sync-center";
import { DesktopUpdateSettings } from "@/components/desktop-update-settings";

export default async function Page() {
    const actor = await requirePermission("settings.view");
    const settings = await db.businessSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    const values = Object.fromEntries(Object.entries(settings).map(([key, value]) => [key, String(value ?? "")]));
    const editable = actor.permissions.includes("settings.update");
    const desktop = process.env.MDL_DESKTOP_MODE === "1" && process.env.VERCEL !== "1";

    return (
        <div className="module-page">
            <ModuleHeader title="Configuración del negocio" description={<>Administra la información general, ventas, inventario y preferencias del minimarket.</>} icon={Settings2} actions={<Badge variant="secondary" className="w-fit rounded-full px-3 py-1 font-normal">
                    {editable ? "Edición habilitada" : "Solo lectura"}
                </Badge>}/>

            <Card className="panel-surface w-full rounded-2xl border shadow-sm">
                <CardHeader>
                    <CardTitle>Información general</CardTitle>
                    <CardDescription>
                        {editable ? "Modifica los parámetros utilizados por el sistema." : "Puedes consultar la configuración, pero no modificarla."}
                    </CardDescription>
                </CardHeader>

                <CardContent>
                    <SettingsForm values={values} editable={editable} />
                </CardContent>
            </Card>

            {desktop && editable && actor.roles.includes("ADMINISTRADOR") && <Card className="panel-surface w-full rounded-2xl border shadow-sm"><CardHeader><CardTitle>Copias de seguridad locales cifradas</CardTitle><CardDescription>Descarga una copia AES-256-GCM de la base de datos. La clave permanece protegida en el perfil cifrado del equipo.</CardDescription></CardHeader><CardContent><a href="/api/local-backup" download className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Descargar copia cifrada</a></CardContent></Card>}
            <SyncCenter desktop={desktop} canManageDevices={actor.permissions.includes("sync.devices.manage") && actor.permissions.includes("sync.view") && (!desktop || actor.email.toLowerCase() === process.env.MDL_OWNER_EMAIL?.toLowerCase())} canSync={actor.permissions.includes("sync.view")} accountEmail={actor.email} />
            {desktop && <DesktopUpdateSettings />}
            <Alert className="border-0 bg-muted/40 shadow-sm">
                <ShieldCheck className="size-4" />
                <AlertTitle>Configuración protegida</AlertTitle>
                <AlertDescription>
                    {desktop ? "La base de datos y las imágenes se guardan en este equipo." : "Las credenciales de Brevo y Cloudinary se administran únicamente mediante variables de entorno del servidor."}
                </AlertDescription>
            </Alert>
        </div>
    );
}

