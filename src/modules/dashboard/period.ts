const LIMA = "America/Lima";
const DAY = 86_400_000;
const limaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: LIMA, year: "numeric", month: "2-digit", day: "2-digit"
});

type QueryValue = string | string[];
export type DashboardSearch = { desde?: QueryValue; hasta?: QueryValue; periodo?: QueryValue; mes?: QueryValue; anio?: QueryValue };
export type DashboardPeriod = ReturnType<typeof dashboardPeriod>;

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function dashboardPeriod(roles: string[], params: DashboardSearch, now = new Date()) {
  const today = limaDate.format(now);
  const monthStart = today.slice(0, 7) + "-01";
  const yearStart = today.slice(0, 4) + "-01-01";
  const canSelectDates = roles.includes("ADMINISTRADOR");
  let from = canSelectDates ? monthStart : today;
  let to = today;
  let mode: "month" | "year" | "custom" = "month";
  let error: string | undefined;

  if (canSelectDates) {
    if (params.desde !== undefined || params.hasta !== undefined) {
      mode = "custom";
      if (validDate(params.desde) && validDate(params.hasta) && params.desde <= params.hasta && params.hasta <= today) {
        from = params.desde;
        to = params.hasta;
      } else {
        error = "Elige fechas válidas hasta hoy. La fecha inicial debe ser igual o anterior a la final.";
      }
    } else if (params.mes !== undefined || params.anio !== undefined) {
      const month = typeof params.mes === "string" && typeof params.anio === "string" && /^\d{1,4}$/.test(params.anio)
        ? `${params.anio.padStart(4, "0")}-${params.mes}-01`
        : "";
      if (validDate(month) && month <= monthStart) {
        from = month;
        if (from < monthStart) {
          const lastDayOfMonth = new Date(from);
          lastDayOfMonth.setUTCMonth(lastDayOfMonth.getUTCMonth() + 1, 0);
          to = lastDayOfMonth.toISOString().slice(0, 10);
        }
      } else {
        error = "Elige un mes y un año válidos hasta el mes actual.";
      }
    } else if (params.periodo === "anio") {
      mode = "year";
      from = yearStart;
    }
  }

  const start = new Date(from + "T00:00:00-05:00");
  const lastDay = new Date(to + "T00:00:00-05:00");
  const end = new Date(lastDay.getTime() + DAY);
  const days = Math.round((end.getTime() - start.getTime()) / DAY);
  const granularity = days === 1 ? "hour" : days <= 31 ? "day" : days <= 92 ? "week" : days <= 730 ? "month" : "year";
  return { from, to, today, monthStart, start, end, canSelectDates, mode, error, granularity } as const;
}

export function periodLabel(from: string, to: string) {
  const formatter = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeZone: "UTC" });
  return formatter.formatRange(new Date(from), new Date(to));
}
