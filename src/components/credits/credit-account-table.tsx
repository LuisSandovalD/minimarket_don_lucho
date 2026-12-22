import Link from "next/link";
import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreditPaymentDialog } from "./credit-payment-dialog";
import { CreditStatus } from "./credit-status";
import { money } from "@/lib/utils";
import { decimal, formatDue, frequencyLabels } from "@/modules/credits/collection";
import type { CreditAccount } from "@/modules/credits/data";

const format = (amount: number) => money(decimal(amount));

export function CreditAccountTable({ rows, canPay, cashOpen }: { rows: CreditAccount[]; canPay: boolean; cashOpen: boolean }) {
  return (
    <Card className="panel-surface min-w-0 rounded-2xl border shadow-sm">
      <CardHeader>
        <CardTitle>Cuentas de clientes</CardTitle>
        <CardDescription>Consulta los saldos y configura los calendarios desde el detalle del cliente.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="w-full">
          <Table>
            <TableHeader><TableRow className="hover:bg-transparent">
              <TableHead className="min-w-48 pl-6">Cliente</TableHead>
              <TableHead className="min-w-40">Calendario / fecha de cobro</TableHead>
              <TableHead className="text-right">Saldo pendiente</TableHead>
              <TableHead className="text-right">Vencido</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="pr-6 text-right">Acciones</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {rows.length ? rows.map(row => (
                <TableRow key={row.id} className="hover:bg-muted/40">
                  <TableCell className="max-w-72 whitespace-normal pl-6">
                    <Link href={`/credits/${row.id}`} className="font-medium hover:underline">{row.name}</Link>
                    <p className="mt-0.5 text-xs text-muted-foreground">{[row.document, row.phone].filter(Boolean).join(" · ") || "Sin documento ni teléfono"}{!row.active ? " · Inactivo" : ""}</p>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <p>{frequencyLabels[row.frequency]}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{row.totals.nextDue ? formatDue(row.totals.nextDue) : row.balance > 0 ? "Sin fecha de cobro" : "—"}</p>
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{format(row.balance)}</TableCell>
                  <TableCell className={`text-right tabular-nums ${row.totals.overdue ? "font-medium text-destructive" : "text-muted-foreground"}`}>{row.totals.overdue ? format(row.totals.overdue) : "—"}</TableCell>
                  <TableCell><CreditStatus balance={row.balance} totals={row.totals}/></TableCell>
                  <TableCell className="pr-6 text-right">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" asChild><Link href={`/credits/${row.id}`}>Detalle</Link></Button>
                      {canPay && row.balance > 0 && <CreditPaymentDialog customerId={row.id} name={row.name} balance={row.balance} cashOpen={cashOpen}/>}
                    </div>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow className="hover:bg-transparent"><TableCell colSpan={6}>
                  <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center">
                    <Wallet className="size-8 text-muted-foreground/40"/>
                    <p className="font-medium">No hay cuentas que coincidan</p>
                    <p className="text-sm text-muted-foreground">Cambia los filtros o selecciona Todos los clientes.</p>
                  </div>
                </TableCell></TableRow>
              )}
            </TableBody>
          </Table>
          <ScrollBar orientation="horizontal"/>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
