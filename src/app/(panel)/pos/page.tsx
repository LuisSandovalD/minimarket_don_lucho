import { SearchIndexProvider } from "@/components/providers/search-index-provider";
import { loadCommercialSearchIndex } from "@/modules/search/index.server";
import { ModuleHeader } from "@/components/panel/module-header";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { customerSearchSelect, presentCustomer } from "@/modules/customers/search";
import { Pos } from "@/components/sales/pos";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { ScanBarcode, TriangleAlert } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function PosPage() {
    const actor = await requirePermission("sales.create");

    const [general, settings, searchIndex] = await Promise.all([
        db.customer.findFirst({ where: { general: true, active: true, deletedAt: null }, select: customerSearchSelect }),
        db.businessSettings.findUnique({ where: { id: "singleton" }, select: { requireDigitalReference: true } }),
        loadCommercialSearchIndex(true)
    ]);

    if (!general) return (
        <Alert className="panel-surface rounded-2xl border shadow-sm">
            <TriangleAlert className="size-4" />
            <AlertTitle>Cliente general no encontrado</AlertTitle>
            <AlertDescription>Ejecuta el seed del proyecto para crear el registro CLIENTE GENERAL antes de utilizar el punto de venta.</AlertDescription>
        </Alert>
    );

    const list = [presentCustomer(general)];

    return (
        <div className="module-page">
            <ModuleHeader title="Punto de venta" description={<>Registra ventas con lector USB, cámara, pagos mixtos y ventas al crédito.</>} icon={ScanBarcode}/>

            <Card className="panel-surface rounded-2xl border shadow-sm">
                <CardContent className="p-3 sm:p-4 lg:p-5">
                    <SearchIndexProvider index={searchIndex}><Pos customerId={general.id} customers={list} canCreateCustomer={actor.permissions.includes("customers.create")} requireDigitalReference={settings?.requireDigitalReference} /></SearchIndexProvider>
                </CardContent>
            </Card>
        </div>
    );
}
