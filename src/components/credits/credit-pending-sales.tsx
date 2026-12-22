import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { dateTime, money } from "@/lib/utils";
import { decimal, dateKey, formatDue, outstanding } from "@/modules/credits/collection";
import type { CreditDetail } from "@/modules/credits/data";

export function CreditPendingSales({ sales, today }: { sales: CreditDetail["sales"]; today: string }) {
  const debts = sales.map(s => ({ ...s, outstanding: outstanding(s) })).filter(s => s.outstanding > 0);
  return (
    <Card className="panel-surface min-w-0 rounded-2xl border shadow-sm">
      <CardHeader>
        <CardTitle>Fiados pendientes</CardTitle>
        <CardDescription>Los abonos se aplican a las ventas más antiguas primero.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="w-full">
          <Table>
            <TableHeader><TableRow className="hover:bg-transparent">
              <TableHead className="pl-6">Venta</TableHead><TableHead>Fecha de venta</TableHead><TableHead>Fecha de cobro</TableHead>
              <TableHead className="text-right">Fiado original</TableHead><TableHead className="pr-6 text-right">Saldo</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {debts.length ? debts.map(s => {
                const due = dateKey(s.collectionDue?.dueDate);
                return (
                  <TableRow key={s.id} className="hover:bg-muted/40">
                    <TableCell className="pl-6 font-medium">{s.code}</TableCell>
                    <TableCell>{dateTime(s.createdAt)}</TableCell>
                    <TableCell className={due && due < today ? "font-medium text-destructive" : "text-muted-foreground"}>{formatDue(due)}{due && due < today ? " · Vencido" : due === today ? " · Hoy" : ""}</TableCell>
                    <TableCell className="text-right">{money(s.creditAmount.toString())}</TableCell>
                    <TableCell className="pr-6 text-right font-semibold tabular-nums">{money(decimal(s.outstanding))}</TableCell>
                  </TableRow>
                );
              }) : <TableRow className="hover:bg-transparent"><TableCell colSpan={5} className="p-8 text-center text-muted-foreground">No hay fiados pendientes.</TableCell></TableRow>}
            </TableBody>
          </Table>
          <ScrollBar orientation="horizontal"/>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
