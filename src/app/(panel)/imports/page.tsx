import { ModuleHeader } from "@/components/panel/module-header";
import { FileSpreadsheet } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { ImportProducts } from "@/components/products/import-products";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ImportsPage() {
  await requirePermission("imports.view");
  return <div className="module-page">
    <ModuleHeader title="Importaciones" description={<>Carga información masiva desde Excel o CSV sin registrar datos uno por uno.</>} icon={FileSpreadsheet} actions={<div className="flex flex-wrap gap-2"><Badge variant="secondary" className="rounded-full px-3 py-1 font-normal">Excel / CSV</Badge><Badge variant="secondary" className="rounded-full px-3 py-1 font-normal">Hasta 5000 filas</Badge></div>}/>
    <Card className="panel-surface rounded-2xl border shadow-sm"><CardHeader><CardTitle className="text-base">Centro de importaciones</CardTitle><CardDescription>Selecciona qué deseas importar, descarga una plantilla opcional, sube tu archivo, relaciona columnas y revisa la vista previa antes de confirmar.</CardDescription></CardHeader><CardContent><ImportProducts/></CardContent></Card>
  </div>;
}
