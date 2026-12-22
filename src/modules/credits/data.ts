import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addDays, addDebt, cents, collectionTotals, emptyTotals, limaDay, matchesStatus, normalizedSearch, type CollectionFrequency, type CollectionStatus, type CollectionTotals } from "./collection";

export const collectionSaleSelect = {
  id: true, customerId: true, code: true, createdAt: true, creditAmount: true,
  collectionDue: { select: { dueDate: true } },
  creditAllocations: { select: { amount: true } },
  refunds: { select: { creditAmount: true } }
} satisfies Prisma.SaleSelect;
export const openCreditWhere: Prisma.SaleWhereInput = { creditAmount: { gt: 0 }, status: { notIn: ["CANCELLED", "REFUNDED", "CREDIT_PAID"] } };
export const collectionCustomerSelect = {
  id: true, firstName: true, lastName: true, legalName: true, dni: true, ruc: true, phone: true, active: true, deletedAt: true, creditLimit: true,
  credit: { select: { id: true, balance: true } },
  collectionPlan: { select: { frequency: true } }
} satisfies Prisma.CustomerSelect;
export type CollectionCustomer = Prisma.CustomerGetPayload<{ select: typeof collectionCustomerSelect }>;
export function customerName(c: Pick<CollectionCustomer, "legalName" | "firstName" | "lastName">) {
  return c.legalName || [c.firstName, c.lastName].filter(Boolean).join(" ") || "Cliente sin nombre";
}
export type CreditAccount = { id: string; name: string; document: string; phone: string; active: boolean; balance: number; limit: number; frequency: CollectionFrequency; totals: CollectionTotals };
export type AccountFilters = { q: string; status: CollectionStatus; frequency: CollectionFrequency | "all"; sort: "debt" | "due" | "name" };
export function filterAccounts(accounts: CreditAccount[], filters: AccountFilters) {
  const q = normalizedSearch(filters.q);
  return accounts.filter(row => {
    const search = normalizedSearch([row.name, row.document, row.phone].join(" "));
    return (!q || q.split(/\s+/).every(part => search.includes(part))) &&
      (filters.frequency === "all" || row.frequency === filters.frequency) && matchesStatus(filters.status, row.balance, row.totals);
  }).sort((a, b) => {
    const byName = () => a.name.localeCompare(b.name, "es-PE") || a.id.localeCompare(b.id);
    if (filters.sort === "name") return byName();
    if (filters.sort === "due") return (a.totals.nextDue ?? "9999-12-31").localeCompare(b.totals.nextDue ?? "9999-12-31") || b.balance - a.balance || byName();
    return b.balance - a.balance || byName();
  });
}
function toAccount(customer: CollectionCustomer, totals: CollectionTotals): CreditAccount {
  return { id: customer.id, name: customerName(customer), document: customer.dni || customer.ruc || "", phone: customer.phone || "", active: customer.active && !customer.deletedAt, balance: cents(customer.credit?.balance ?? "0"), limit: cents(customer.creditLimit), frequency: customer.collectionPlan?.frequency ?? "NONE", totals };
}
export function summarizeAccounts(accounts: CreditAccount[]) {
  return accounts.reduce((s, a) => {
    if (a.balance <= 0) return s;
    s.balance += a.balance; s.debtors++;
    s.overdue += a.totals.overdue; s.today += a.totals.today; s.soon += a.totals.soon; s.unscheduled += a.totals.unscheduled;
    if (a.totals.overdue) s.overdueCount++;
    if (a.totals.today) s.todayCount++;
    if (a.totals.soon) s.soonCount++;
    return s;
  }, { balance: 0, debtors: 0, overdue: 0, today: 0, soon: 0, unscheduled: 0, overdueCount: 0, todayCount: 0, soonCount: 0 });
}
export type CollectionSummary = ReturnType<typeof summarizeAccounts>;

export async function loadAccounts(today = limaDay()) {
  // Read the account balances and unpaid sales from the same database snapshot.
  const [customers, sales] = await db.$transaction([
    db.customer.findMany({ where: { general: false, OR: [{ deletedAt: null }, { credit: { balance: { gt: 0 } } }] }, select: collectionCustomerSelect }),
    db.sale.findMany({ where: { ...openCreditWhere, customer: { general: false, credit: { balance: { gt: 0 } } } }, select: collectionSaleSelect })
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  const totals = new Map<string, CollectionTotals>();
  const soon = addDays(today, 7);
  for (const sale of sales) {
    const current = totals.get(sale.customerId) ?? emptyTotals();
    addDebt(current, sale, today, soon);
    totals.set(sale.customerId, current);
  }
  return customers.map(customer => toAccount(customer, totals.get(customer.id) ?? emptyTotals()));
}
export async function loadCreditAlerts(today = limaDay()) {
  const sales = await db.sale.findMany({ where: { ...openCreditWhere, collectionDue: { dueDate: { lte: new Date(addDays(today, 7) + "T00:00:00Z") } }, customer: { general: false, credit: { balance: { gt: 0 } } } }, select: { ...collectionSaleSelect, customer: { select: collectionCustomerSelect } } });
  const rows = new Map<string, CreditAccount>();
  const soon = addDays(today, 7);
  for (const sale of sales) {
    const row = rows.get(sale.customerId) ?? toAccount(sale.customer, emptyTotals());
    addDebt(row.totals, sale, today, soon);
    rows.set(sale.customerId, row);
  }
  return summarizeAccounts([...rows.values()]);
}

export const CREDIT_HISTORY_PAGE_SIZE = 25;

export async function loadCreditDetail(customerId: string, page: number, today = limaDay()) {
  const take = CREDIT_HISTORY_PAGE_SIZE;
  return db.$transaction(async tx => {
    const customer = await tx.customer.findFirst({ where: { id: customerId, general: false, OR: [{ deletedAt: null }, { credit: { balance: { gt: 0 } } }] }, select: collectionCustomerSelect });
    if (!customer) return null;
    const sales = await tx.sale.findMany({ where: { ...openCreditWhere, customerId }, select: collectionSaleSelect, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    const account = toAccount(customer, collectionTotals(sales, today));
    const creditId = customer.credit?.id;
    const count = creditId ? await tx.creditMovement.count({ where: { creditId } }) : 0;
    const totalPages = Math.max(1, Math.ceil(count / take)), currentPage = Math.max(1, Math.min(totalPages, page));
    const movements = creditId ? await tx.creditMovement.findMany({
      where: { creditId }, select: { id: true, type: true, amount: true, balanceAfter: true, notes: true, referenceId: true, referenceType: true, createdAt: true, user: { select: { name: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take, skip: (currentPage - 1) * take
    }) : [];
    const paymentIds = movements.filter(m => m.type === "PAYMENT" && m.referenceId).map(m => m.referenceId!);
    const payments = paymentIds.length ? await tx.creditPayment.findMany({ where: { id: { in: paymentIds }, creditId }, select: { id: true, paymentMethod: true } }) : [];
    const methods = new Map(payments.map(p => [p.id, p.paymentMethod]));
    const latestPayments = creditId ? await tx.creditPayment.aggregate({ where: { creditId }, _sum: { amount: true } }) : null;
    return { account, sales, movements: movements.map(m => ({ ...m, method: m.referenceId ? methods.get(m.referenceId) : undefined })), currentPage, totalPages, count, paidTotal: cents(latestPayments?._sum.amount ?? "0") };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export type CreditDetail = NonNullable<Awaited<ReturnType<typeof loadCreditDetail>>>;
