import Link from "next/link";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { auditPagination, auditPageLinks } from "@/modules/audit/pagination";
import { requirePermission } from "@/lib/auth";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Activity, Database, ShieldCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { presentAuditEvent, type AuditTone } from "@/modules/audit/presentation";

export const dynamic = "force-dynamic";

const actionColors: Record<AuditTone, string> = {
    success: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
    update: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200",
    error: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
    info: "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200",
    warning: "bg-yellow-100 text-yellow-900 dark:bg-yellow-950 dark:text-yellow-200"
};

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
    await requirePermission("audit.view");

    const { page: requested } = await searchParams;
    const total = await db.auditLog.count();
    const { page, totalPages, skip, take, first, last } = auditPagination(requested, total);
    const rows = await db.auditLog.findMany({
        select: { id: true, createdAt: true, module: true, action: true, resource: true, ip: true, user: { select: { name: true, roles: { select: { role: { select: { name: true, active: true } } } } } } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip, take
    });
    const pages = auditPageLinks(page, totalPages);
    const href = (p: number) => `/audit?page=${p}`;

    const initials = (name?: string | null) =>
        name?.split(" ").filter(Boolean).slice(0, 2).map(x => x[0]).join("").toUpperCase() || "S";

    return (
        <TooltipProvider>
            <div className="w-full space-y-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <ShieldCheck className="size-5 text-muted-foreground" />
                            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Auditoría</h1>
                        </div>
                        <p className="text-sm text-muted-foreground">Registro inmutable de acciones sensibles realizadas dentro del sistema.</p>
                    </div>

                    <Badge variant="secondary" className="w-fit rounded-full px-3 py-1 font-normal">
                        {total.toLocaleString("es-PE")} registros
                    </Badge>
                </div>

                <Card className="border-0 shadow-sm">
                    <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Activity className="size-4 text-muted-foreground" />
                                Actividad del sistema
                            </CardTitle>
                            <CardDescription>Historial de eventos registrados por usuarios y procesos internos.</CardDescription>
                        </div>
                    </CardHeader>

                    <CardContent className="p-0">
                        <ScrollArea className="w-full">
                            <Table>
                                <TableHeader>
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead className="min-w-44 pl-6">Fecha y hora (Lima)</TableHead>
                                        <TableHead className="min-w-52">Usuario</TableHead>
                                        <TableHead>Módulo</TableHead>
                                        <TableHead>Acción</TableHead>
                                        <TableHead className="min-w-48">Recurso</TableHead>
                                        <TableHead className="min-w-32 pr-6">IP</TableHead>
                                    </TableRow>
                                </TableHeader>

                                <TableBody>
                                    {rows.length ? rows.map(row => {
                                        const event = presentAuditEvent(row);
                                        return (
                                            <TableRow key={row.id} className="border-0 hover:bg-muted/40">
                                                <TableCell className="pl-6 text-sm text-muted-foreground">
                                                    <time dateTime={row.createdAt.toISOString()}>{event.date}</time>
                                                </TableCell>

                                                <TableCell>
                                                    <div className="flex items-center gap-3">
                                                        <Avatar className="size-8 shadow-sm">
                                                            <AvatarFallback className="text-xs font-semibold">
                                                                {initials(row.user?.name)}
                                                            </AvatarFallback>
                                                        </Avatar>

                                                        <div className="min-w-0">
                                                            <p className="truncate text-sm font-medium">{row.user?.name || "Sistema"}</p>
                                                            <p className="max-w-52 whitespace-normal break-words text-xs text-muted-foreground">{row.user ? row.user.roles.map(({role})=>role.name + (role.active ? "" : " (inactivo)")).join(", ") || "Sin rol asignado" : "Proceso interno"}</p>
                                                        </div>
                                                    </div>
                                                </TableCell>

                                                <TableCell>
                                                    <Badge variant="secondary" className="font-normal">
                                                        {event.module}
                                                    </Badge>
                                                </TableCell>

                                                <TableCell>
                                                    <Badge variant="secondary" className={`max-w-60 whitespace-normal font-medium ${actionColors[event.action.tone]}`}>
                                                        {event.action.label}
                                                    </Badge>
                                                </TableCell>

                                                <TableCell>
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <div className="flex max-w-72 cursor-default items-center gap-2">
                                                                <Database className="size-4 shrink-0 text-muted-foreground" />
                                                                <span className="truncate text-sm">{event.resource}</span>
                                                            </div>
                                                        </TooltipTrigger>
                                                        <TooltipContent>{event.resource}</TooltipContent>
                                                    </Tooltip>
                                                </TableCell>

                                                <TableCell className="pr-6 font-mono text-xs text-muted-foreground">
                                                    {row.ip || "—"}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    }) : (
                                        <TableRow className="hover:bg-transparent">
                                            <TableCell colSpan={6}>
                                                <div className="flex min-h-52 flex-col items-center justify-center text-center">
                                                    <ShieldCheck className="mb-3 size-9 text-muted-foreground/40" />
                                                    <p className="text-sm font-medium">Sin registros de auditoría</p>
                                                    <p className="mt-1 text-xs text-muted-foreground">Las acciones sensibles aparecerán aquí cuando sean registradas.</p>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                            <ScrollBar orientation="horizontal" />
                        </ScrollArea>
                    </CardContent>
                    <div className="flex flex-col gap-3 border-t px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                        <p className="text-xs text-muted-foreground">Mostrando {first}–{last} de {total} registros · Página {page} de {totalPages}</p>
                        {totalPages>1&&<nav aria-label="Paginación de auditoría" className="flex flex-wrap items-center gap-2">
                            {page>1?<Button variant="outline" size="sm" asChild><Link href={href(page-1)}><ChevronLeft/>Anterior</Link></Button>:<Button variant="outline" size="sm" disabled><ChevronLeft/>Anterior</Button>}
                            {pages.map((p,i)=><div key={p} className="flex items-center gap-1">{i>0&&p-pages[i-1]>1&&<span className="text-xs text-muted-foreground">…</span>}{p===page?<Button size="sm" aria-current="page" disabled>{p}</Button>:<Button asChild size="sm" variant="ghost"><Link href={href(p)} aria-label={`Ir a página ${p}`}>{p}</Link></Button>}</div>)}
                            {page<totalPages?<Button variant="outline" size="sm" asChild><Link href={href(page+1)}>Siguiente<ChevronRight/></Link></Button>:<Button variant="outline" size="sm" disabled>Siguiente<ChevronRight/></Button>}
                        </nav>}
                    </div>
                </Card>
                <p className="text-xs text-muted-foreground">Se muestran los roles asignados actualmente a cada usuario, no necesariamente los que tenía al realizar la acción.</p>
            </div>
        </TooltipProvider>
    );
}
