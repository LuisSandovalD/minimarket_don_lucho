import Link from "next/link";
import { Button } from "@/components/ui/button";

export function CreditCashNotice({ canViewCash }: { canViewCash: boolean }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-sm">
    <p>Necesitas una caja abierta para registrar abonos.</p>
    {canViewCash && <Button asChild variant="outline" size="sm"><Link href="/cash">Ir a caja</Link></Button>}
  </div>;
}
