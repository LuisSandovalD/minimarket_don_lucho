import { describe, expect, it } from "vitest";
import { dashboardPeriod } from "./period";

const now = new Date("2026-12-01T04:59:59.999Z");
const admin = ["ADMINISTRADOR"];

describe("dashboard period", () => {
  it("defaults to the current month in Lima for an administrator", () => {
    const period = dashboardPeriod(admin, {}, now);
    expect(period).toMatchObject({ from: "2026-11-01", to: "2026-11-30", granularity: "day" });
    expect(period.start.toISOString()).toBe("2026-11-01T05:00:00.000Z");
    expect(period.end.toISOString()).toBe("2026-12-01T05:00:00.000Z");
  });

  it("accepts both endpoints of a custom range and also supports the year shortcut", () => {
    const custom = dashboardPeriod(admin, { desde: "2026-09-03", hasta: "2026-09-19" }, now);
    expect(custom.start.toISOString()).toBe("2026-09-03T05:00:00.000Z");
    expect(custom.end.toISOString()).toBe("2026-09-20T05:00:00.000Z");
    expect(dashboardPeriod(admin, { periodo: "anio" }, now)).toMatchObject({ from: "2026-01-01", to: "2026-11-30", granularity: "month" });
  });

  it.each(["CAJERO", "ALMACÉN", "SUPERVISOR"])("ignores historical query parameters for %s", role => {
    const period = dashboardPeriod([role], { desde: "2026-01-01", hasta: "2026-09-01", periodo: "anio" }, now);
    expect(period).toMatchObject({ canSelectDates: false, from: "2026-11-30", to: "2026-11-30", granularity: "hour" });
  });

  it.each([
    { desde: "2026-02-30", hasta: "2026-11-02" },
    { desde: "2026-11-15", hasta: "2026-11-14" },
    { desde: "2026-11-01", hasta: "2026-12-01" },
    { desde: ["2026-11-01", "2026-11-02"], hasta: "2026-11-03" }
  ])("falls back to the month for an invalid range", params => {
    const period = dashboardPeriod(admin, params, now);
    expect(period.error).toBeDefined();
    expect(period.from).toBe("2026-11-01");
  });
});
