export const frequencies = ["NONE", "SEMIMONTHLY", "MONTH_END"] as const;
export type CollectionFrequency = typeof frequencies[number];
export const frequencyLabels: Record<CollectionFrequency, string> = {
  NONE: "Sin calendario", SEMIMONTHLY: "Quincenal (15 y fin de mes)", MONTH_END: "Fin de mes"
};
export const collectionStatuses = ["pending", "all", "overdue", "today", "soon", "unscheduled", "paid"] as const;
export type CollectionStatus = typeof collectionStatuses[number];

export function limaDay(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  return ["year", "month", "day"].map(type => parts.find(p => p.type === type)!.value).join("-");
}

export function dateOnly(day: string): Date { return new Date(day + "T00:00:00.000Z"); }
export function dateKey(day: Date | null | undefined): string | null { return day ? day.toISOString().slice(0, 10) : null; }
export function addDays(day: string, howMany: number): string {
  const d = dateOnly(day); d.setUTCDate(d.getUTCDate() + howMany); return d.toISOString().slice(0, 10);
}
export function cutoffDate(day: string, frequency: CollectionFrequency): string | null {
  if (frequency === "NONE") return null;
  const d = dateOnly(day);
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
  if (frequency === "SEMIMONTHLY" && d.getUTCDate() <= 15) end.setUTCDate(15);
  return end.toISOString().slice(0, 10);
}
export function formatDue(day: string | null): string {
  return day ? day.split("-").reverse().join("/") : "Sin fecha";
}

// Database amounts have two decimal places; use integer cents for exact arithmetic.
export function cents(value: string | { toString(): string }): number {
  const raw = value.toString();
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) throw new Error("Importe monetario inválido.");
  const n = Number(match[2]) * 100 + Number((match[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(n)) throw new Error("Importe fuera de rango.");
  return match[1] ? -n : n;
}
export function decimal(c: number): string { return (c / 100).toFixed(2); }
export function parsePayment(value: string): number | null {
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(value)) return null;
  const result = cents(value);
  return result > 0 ? result : null;
}

type Monetary = string | { toString(): string };
export type DebtInput = {
  creditAmount: Monetary;
  creditAllocations: { amount: Monetary }[];
  refunds: { creditAmount: Monetary }[];
};
export function outstanding(sale: DebtInput): number {
  return Math.max(0, cents(sale.creditAmount) - sale.creditAllocations.reduce((sum, a) => sum + cents(a.amount), 0) - sale.refunds.reduce((sum, refund) => sum + cents(refund.creditAmount), 0));
}
export type DueSale = DebtInput & { collectionDue: { dueDate: Date } | null };
export type CollectionTotals = { outstanding: number; overdue: number; today: number; soon: number; unscheduled: number; nextDue: string | null };
export const emptyTotals = (): CollectionTotals => ({ outstanding: 0, overdue: 0, today: 0, soon: 0, unscheduled: 0, nextDue: null });
export function collectionTotals(sales: DueSale[], today: string): CollectionTotals {
  const totals = emptyTotals();
  const soon = addDays(today, 7);
  for (const sale of sales) addDebt(totals, sale, today, soon);
  return totals;
}
export function addDebt(totals: CollectionTotals, sale: DueSale, today: string, soon: string): void {
  const amount = outstanding(sale);
  if (!amount) return;
  totals.outstanding += amount;
  const due = dateKey(sale.collectionDue?.dueDate);
  if (!due) { totals.unscheduled += amount; return; }
  if (!totals.nextDue || due < totals.nextDue) totals.nextDue = due;
  if (due < today) totals.overdue += amount;
  else if (due === today) totals.today += amount;
  else if (due <= soon) totals.soon += amount;
}
export function accountStatus(balance: number, totals: CollectionTotals): "paid" | "overdue" | "today" | "soon" | "unscheduled" | "pending" {
  if (balance <= 0) return "paid";
  if (totals.overdue > 0) return "overdue";
  if (totals.today > 0) return "today";
  if (totals.soon > 0) return "soon";
  if (totals.unscheduled > 0 || totals.outstanding !== balance) return "unscheduled";
  return "pending";
}
export function matchesStatus(status: CollectionStatus, balance: number, totals: CollectionTotals): boolean {
  if (status === "all") return true;
  if (status === "paid") return balance <= 0;
  if (balance <= 0) return false;
  if (status === "pending") return true;
  if (status === "unscheduled") return totals.unscheduled > 0 || totals.outstanding !== balance;
  return totals[status] > 0;
}

export function normalizedSearch(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-PE").trim();
}
