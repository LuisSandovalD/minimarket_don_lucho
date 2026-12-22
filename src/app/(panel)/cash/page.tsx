import { ModuleHeader } from "@/components/panel/module-header";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { CashForm } from "@/components/sales/cash-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Banknote } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function CashPage() {
    const user = await requirePermission("cash.view");
    const [registers, session] = await Promise.all([
        db.cashRegister.findMany({ where: { active: true } }),
        db.cashSession.findFirst({ where: { userId: user.id, status: "OPEN" } })
    ]);

    return (
        <div className="module-page">
            <ModuleHeader title="Caja" description={<>{session ? "Tu caja está abierta. Registra el cierre con el efectivo contado." : "Abre una caja antes de realizar ventas."}</>} icon={Banknote} actions={<Badge variant={session ? "default" : "secondary"} className="w-fit rounded-full px-3 py-1 font-normal">
                    {session ? "Caja abierta" : "Caja cerrada"}
                </Badge>}/>

            <Card className="panel-surface rounded-2xl border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-base">{session ? "Cerrar caja" : "Abrir caja"}</CardTitle>
                    <CardDescription>
                        {session ? "El cierre registra la diferencia entre lo contado y lo esperado." : "Selecciona la caja y declara el monto inicial en efectivo."}
                    </CardDescription>
                </CardHeader>

                <CardContent>
                    <CashForm registers={registers} session={session ? { id: session.id, openingAmount: session.openingAmount.toString() } : null} />
                </CardContent>
            </Card>
        </div>
    );
}
