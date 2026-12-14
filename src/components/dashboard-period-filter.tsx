"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { DashboardPeriod } from "@/modules/dashboard/period";

const monthFormatter = new Intl.DateTimeFormat("es-PE", { month: "long", timeZone: "UTC" });
const months = Array.from({ length: 12 }, (_, index) => ({
  key: String(index + 1).padStart(2, "0"),
  label: monthFormatter.format(new Date(Date.UTC(2000, index, 1)))
}));

export function DashboardPeriodFilter({ from, to, today, monthStart, mode, error }: Pick<
  DashboardPeriod, "from" | "to" | "today" | "monthStart" | "mode"
> & { error?: string }) {
  const initialMonth = mode === "month" ? from : monthStart;
  const [customOpen, setCustomOpen] = useState(mode === "custom");
  const [month, setMonth] = useState(initialMonth.slice(5, 7));
  const [year, setYear] = useState(initialMonth.slice(0, 4));
  const currentYear = today.slice(0, 4);
  const currentMonth = today.slice(5, 7);

  return (
    <Card className="shadow-sm">
      <CardContent className="space-y-4 px-5">
        <div className="flex flex-wrap items-end gap-3">
          <form action="/dashboard" method="get" aria-label="Seleccionar mes" className="flex flex-wrap items-end gap-3">
            <div className="min-w-36 space-y-1.5">
              <Label htmlFor="dashboard-month">Mes</Label>
              <Select name="mes" value={month} onValueChange={value => { if (value) setMonth(value) }} required>
                <SelectTrigger id="dashboard-month" className="capitalize"><SelectValue>{months[Number(month) - 1].label}</SelectValue></SelectTrigger>
                <SelectContent>
                  {months.map(({ key, label }) => (
                    <SelectItem key={key} value={key} disabled={year === currentYear && key > currentMonth} className="capitalize">
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-24 space-y-1.5">
              <Label htmlFor="dashboard-year">Año</Label>
              <Input id="dashboard-year" name="anio" type="number" min="1" max={currentYear}
                value={year} required onChange={event => {
                  const selected = event.target.value;
                  setYear(selected);
                  if (selected === currentYear && month > currentMonth) setMonth(currentMonth);
                }} />
            </div>
            <Button type="submit" size="sm">Ver mes</Button>
          </form>
          <Button asChild variant={mode === "year" ? "secondary" : "outline"} size="sm">
            <Link href="/dashboard?periodo=anio" aria-current={mode === "year" ? "true" : undefined}>Este año</Link>
          </Button>
          <Button type="button" variant={customOpen ? "secondary" : "outline"} size="sm"
            aria-expanded={customOpen} aria-controls="dashboard-custom-period" onClick={() => setCustomOpen(!customOpen)}>
            Personalizado
          </Button>
        </div>

        <div id="dashboard-custom-period" hidden={!customOpen}>
          <form action="/dashboard" method="get" className="flex flex-wrap items-end gap-3 border-t pt-4" aria-label="Rango personalizado">
            <div className="min-w-36 space-y-1.5">
              <Label htmlFor="dashboard-from">Desde</Label>
              <Input type="date" id="dashboard-from" name="desde" defaultValue={from} max={today} required />
            </div>
            <div className="min-w-36 space-y-1.5">
              <Label htmlFor="dashboard-to">Hasta</Label>
              <Input type="date" id="dashboard-to" name="hasta" defaultValue={to} max={today} required />
            </div>
            <Button type="submit" size="sm">Aplicar fechas</Button>
          </form>
        </div>

        {error && <Alert variant="destructive"><AlertDescription>{error} Se está mostrando el mes actual.</AlertDescription></Alert>}
      </CardContent>
    </Card>
  );
}
