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
    <Card className="rounded-2xl shadow-sm">
      <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-end gap-4">
          <form action="/dashboard" method="get" aria-label="Seleccionar mes" className="flex w-full flex-wrap items-end gap-3 sm:w-auto">
            <div className="min-w-32 flex-1 space-y-2 sm:w-40 sm:flex-none">
              <Label className="block" htmlFor="dashboard-month">Mes</Label>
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
            <div className="w-24 space-y-2">
              <Label className="block" htmlFor="dashboard-year">Año</Label>
              <Input id="dashboard-year" name="anio" type="number" min="1" max={currentYear}
                value={year} required onChange={event => {
                  const selected = event.target.value;
                  setYear(selected);
                  if (selected === currentYear && month > currentMonth) setMonth(currentMonth);
                }} />
            </div>
            <Button type="submit" className="w-full sm:w-auto">Ver mes</Button>
          </form>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant={mode === "year" ? "secondary" : "outline"}>
              <Link href="/dashboard?periodo=anio" aria-current={mode === "year" ? "true" : undefined}>Este año</Link>
            </Button>
            <Button type="button" variant={customOpen ? "secondary" : "outline"}
              aria-expanded={customOpen} aria-controls="dashboard-custom-period" onClick={() => setCustomOpen(!customOpen)}>
              Personalizado
            </Button>
          </div>
        </div>

        <div id="dashboard-custom-period" hidden={!customOpen}>
          <form action="/dashboard" method="get" className="flex flex-wrap items-end gap-4 border-t pt-4" aria-label="Rango personalizado">
            <div className="min-w-32 flex-1 space-y-2 sm:flex-none">
              <Label className="block" htmlFor="dashboard-from">Desde</Label>
              <Input type="date" id="dashboard-from" name="desde" defaultValue={from} max={today} required />
            </div>
            <div className="min-w-32 flex-1 space-y-2 sm:flex-none">
              <Label className="block" htmlFor="dashboard-to">Hasta</Label>
              <Input type="date" id="dashboard-to" name="hasta" defaultValue={to} max={today} required />
            </div>
            <Button type="submit" className="w-full sm:w-auto">Aplicar fechas</Button>
          </form>
        </div>

        {error && <Alert variant="destructive"><AlertDescription>{error} Se está mostrando el mes actual.</AlertDescription></Alert>}
      </CardContent>
    </Card>
  );
}
