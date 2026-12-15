import { ModuleHeader } from "@/components/panel/module-header";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { SettingsForm } from "@/components/settings-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Settings2, ShieldCheck } from "lucide-react";

export default async function Page() {
    const actor = await requirePermission("settings.view");
    const settings = await db.businessSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    const values = Object.fromEntries(Object.entries(settings).map(([key, value]) => [key, String(value ?? "")]));
    const editable = actor.permissions.includes("settings.update");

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

            <Alert className="border-0 bg-muted/40 shadow-sm">
                <ShieldCheck className="size-4" />
                <AlertTitle>Configuración protegida</AlertTitle>
                <AlertDescription>
                    Las credenciales de Brevo y Cloudinary se administran únicamente mediante variables de entorno del servidor.
                </AlertDescription>
            </Alert>
        </div>
    );
}
