import { describe, expect, it } from "vitest";
import { accountStatus, cents, collectionTotals, cutoffDate, dateOnly, limaDay, matchesStatus, normalizedSearch, outstanding, parsePayment, type DueSale } from "./collection";

const sale = (creditAmount: string, dueDate: string | null, paid = "0", refund = "0"): DueSale => ({
  creditAmount, collectionDue: dueDate ? { dueDate: dateOnly(dueDate) } : null, creditAllocations: [{ amount: paid }], refunds: [{ creditAmount: refund }]
});
describe("calendario de cobro", () => {
  it("usa el día local de Lima y no UTC", () => {
    expect(limaDay(new Date("2026-12-16T03:00:00Z"))).toBe("2026-12-15");
    expect(limaDay(new Date("2026-12-16T05:00:00Z"))).toBe("2026-12-16");
  });
  it("establece el 15 y el último día real del mes", () => {
    expect(cutoffDate("2026-12-15", "SEMIMONTHLY")).toBe("2026-12-15");
    expect(cutoffDate("2026-12-16", "SEMIMONTHLY")).toBe("2026-12-31");
    expect(cutoffDate("2028-02-16", "SEMIMONTHLY")).toBe("2028-02-29");
    expect(cutoffDate("2027-02-01", "MONTH_END")).toBe("2027-02-28");
    expect(cutoffDate("2026-04-14", "MONTH_END")).toBe("2026-04-30");
    expect(cutoffDate("2026-04-14", "NONE")).toBeNull();
  });
});
describe("saldos y alertas de cobro", () => {
  it("descuenta abonos y devoluciones sin errores de coma flotante", () => {
    expect(outstanding(sale("109", "2026-12-15", "100"))).toBe(900);
    expect(outstanding(sale("109", null, "99.99", "0.01"))).toBe(900);
    expect(outstanding(sale("9", null, "9"))).toBe(0);
    expect(outstanding(sale("9", null, "10"))).toBe(0);
  });
  it("clasifica los importes sin alertar saldos ya cancelados", () => {
    const totals = collectionTotals([
      sale("109", "2026-12-15", "100"),
      sale("30", "2026-12-22"),
      sale("40", "2026-12-29"),
      sale("50", "2026-12-30"),
      sale("20", null),
      sale("1000", "2026-12-01", "1000")
    ], "2026-12-22");
    expect(totals).toEqual({ outstanding: 14900, overdue: 900, today: 3000, soon: 4000, unscheduled: 2000, nextDue: "2026-12-15" });
    expect(accountStatus(14900, totals)).toBe("overdue");
    expect(matchesStatus("overdue", 14900, totals)).toBe(true);
    expect(matchesStatus("today", 14900, totals)).toBe(true);
    expect(matchesStatus("soon", 14900, totals)).toBe(true);
    expect(matchesStatus("unscheduled", 14900, totals)).toBe(true);
    expect(matchesStatus("pending", 0, totals)).toBe(false);
    expect(matchesStatus("paid", 0, totals)).toBe(true);
    expect(accountStatus(0, totals)).toBe("paid");
  });
  it("distingue cuentas sin vencimiento y próximas a un cambio de mes", () => {
    const due = collectionTotals([sale("12", "2027-01-03")], "2026-12-30");
    expect(accountStatus(1200, due)).toBe("soon");
    expect(accountStatus(1200, collectionTotals([sale("12", null)], "2026-12-30"))).toBe("unscheduled");
  });
  it("valida importes y normaliza el filtro de clientes", () => {
    expect(cents("0.29")).toBe(29);
    for (const invalid of ["-1", "0", "1e3", "2.123", "NaN", ""]) expect(parsePayment(invalid)).toBeNull();
    expect(parsePayment("100.01")).toBe(10001);
    expect(normalizedSearch("  ÁLVAREZ  ")).toBe("alvarez");
  });
});
