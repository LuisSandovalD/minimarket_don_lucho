const LIMA = "America/Lima";
const DAY = 86_400_000;
const limaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: LIMA, year: "numeric", month: "2-digit", day: "2-digit"
});

export type DashboardSearch = { desde?: string | string[]; hasta?: string | string[]; periodo?: string | string[] };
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
  let error: string | undefined;

  if (canSelectDates) {
    if (params.desde !== undefined || params.hasta !== undefined) {
      if (validDate(params.desde) && validDate(params.hasta) && params.desde <= params.hasta && params.hasta <= today) {
        from = params.desde;
        to = params.hasta;
      } else {
        error = "Elige fechas válidas hasta hoy. La fecha inicial debe ser igual o anterior a la final.";
      }
    } else if (params.periodo === "anio") {
      from = yearStart;
    }
  }

  const start = new Date(from + "T00:00:00-05:00");
  const lastDay = new Date(to + "T00:00:00-05:00");
  const end = new Date(lastDay.getTime() + DAY);
  const days = Math.round((end.getTime() - start.getTime()) / DAY);
  const granularity = days === 1 ? "hour" : days <= 31 ? "day" : days <= 92 ? "week" : days <= 730 ? "month" : "year";
  return { from, to, today, monthStart, start, end, canSelectDates, error, granularity } as const;
}

export function periodLabel(from: string, to: string) {
  const formatter = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeZone: "UTC" });
  return formatter.formatRange(new Date(from), new Date(to));
}
