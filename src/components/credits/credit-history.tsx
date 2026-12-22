import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dateTime, money } from "@/lib/utils";
import { PAYMENT_LABELS } from "@/lib/payment-methods";
import { cents, decimal } from "@/modules/credits/collection";
import type { CreditDetail } from "@/modules/credits/data";

const format = (amount: number) => money(decimal(amount));
const labels: Record<string, string> = { CHARGE: "Fiado", PAYMENT: "Abono", ADJUSTMENT: "Ajuste", CANCELLATION: "Anulación / devolución" };

export function CreditHistory({ movements }: { movements: CreditDetail["movements"] }) {
  return (
    <Card className="panel-surface min-w-0 rounded-2xl border shadow-sm">
      <CardHeader>
        <CardTitle>Historial de abonos y movimientos</CardTitle>
        <CardDescription>Consulta el importe registrado y el saldo resultante en cada movimiento.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="w-full">
          <Table>
            <TableHeader><TableRow className="hover:bg-transparent">
              <TableHead className="pl-6">Fecha</TableHead><TableHead>Movimiento</TableHead><TableHead>Detalle / método</TableHead>
              <TableHead className="text-right">Saldo anterior</TableHead><TableHead className="text-right">Importe</TableHead>
              <TableHead className="text-right">Saldo resultante</TableHead><TableHead className="pr-6">Registrado por</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {movements.length ? movements.map(m => {
                const amount = cents(m.amount), after = cents(m.balanceAfter);
                return <TableRow key={m.id} className="hover:bg-muted/40">
                  <TableCell className="whitespace-nowrap pl-6">{dateTime(m.createdAt)}</TableCell>
                  <TableCell className="font-medium">{labels[m.type] ?? m.type}</TableCell>
                  <TableCell className="max-w-64 whitespace-normal">{m.method && <p>{PAYMENT_LABELS[m.method] ?? m.method}</p>}<p className="text-xs text-muted-foreground">{m.notes || "—"}</p></TableCell>
                  <TableCell className="text-right tabular-nums">{format(after - amount)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{amount < 0 ? "−" : "+"}{format(Math.abs(amount))}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{format(after)}</TableCell>
                  <TableCell className="pr-6">{m.user.name}</TableCell>
                </TableRow>;
              }) : <TableRow className="hover:bg-transparent"><TableCell colSpan={7} className="p-8 text-center text-muted-foreground">Aún no hay movimientos.</TableCell></TableRow>}
            </TableBody>
          </Table>
          <ScrollBar orientation="horizontal"/>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
