import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const { transact, permission, audit } = vi.hoisted(() => ({ transact: vi.fn(), permission: vi.fn(), audit: vi.fn() }));
// Preserve the real idempotency implementation; only substitute the database transaction.
vi.mock("@/lib/transaction", async (importOriginal) => ({ ...await importOriginal<typeof import("@/lib/transaction")>(), transact }));
vi.mock("@/lib/auth", () => ({ requirePermission: permission }));
vi.mock("@/lib/audit", () => ({ audit }));
import { executeOperation } from "@/modules/operations/service";

const d = (value: string | number) => new Prisma.Decimal(value);
const input = { kind: "credit-payment", key: "123e4567-e89b-42d3-a456-426614174000", customerId: "customer", amount: "100.00", method: "CASH", reason: "Pago de quincena" };
let stored: Record<string, unknown> | null;
const tx = {
  operation: { findUnique: vi.fn(async () => stored), create: vi.fn(async ({ data }) => { stored = data; }) },
  cashSession: { findFirst: vi.fn(async () => ({ id: "cash" })) },
  customerCredit: { findUnique: vi.fn(async () => ({ id: "credit", balance: d(109) })), update: vi.fn(async () => ({ balance: d(9) })) },
  creditPayment: { create: vi.fn(async () => ({ id: "payment" })) },
  sale: { findMany: vi.fn(async () => [
    { id: "older", creditAmount: d(60), creditAllocations: [], refunds: [], status: "CREDIT_PENDING" },
    { id: "newer", creditAmount: d(49), creditAllocations: [], refunds: [], status: "CREDIT_PENDING" }
  ]), update: vi.fn() },
  creditPaymentAllocation: { create: vi.fn() }, creditMovement: { create: vi.fn() }, cashMovement: { create: vi.fn() }
};

beforeEach(() => { vi.clearAllMocks(); stored = null; permission.mockResolvedValue({ id: "cashier" }); transact.mockImplementation(work => work(tx)); });
describe("registro de un abono en caja", () => {
  it("aplica 100 a las ventas antiguas primero, conserva 9 y no duplica al reintentar", async () => {
    const receipt = await executeOperation(input);
    expect(receipt).toEqual({ id: "payment", amount: "100.00", balanceBefore: "109.00", balanceAfter: "9.00" });
    expect(permission).toHaveBeenCalledWith("credits.receive_payment");
    expect(tx.creditPaymentAllocation.create).toHaveBeenNthCalledWith(1, { data: { paymentId: "payment", saleId: "older", amount: d(60) } });
    expect(tx.creditPaymentAllocation.create).toHaveBeenNthCalledWith(2, { data: { paymentId: "payment", saleId: "newer", amount: d(40) } });
    expect(tx.sale.update).toHaveBeenCalledTimes(1);
    expect(tx.sale.update).toHaveBeenCalledWith({ where: { id: "older" }, data: { status: "CREDIT_PAID" } });
    expect(tx.creditMovement.create).toHaveBeenCalledWith({ data: expect.objectContaining({ type: "PAYMENT", amount: d(-100), balanceAfter: d(9) }) });
    expect(tx.cashMovement.create).toHaveBeenCalledWith({ data: expect.objectContaining({ type: "CREDIT_PAYMENT", amount: d(100), cashSessionId: "cash" }) });
    expect(await executeOperation(input)).toEqual(receipt);
    expect(tx.creditPayment.create).toHaveBeenCalledTimes(1);
    expect(tx.cashMovement.create).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledTimes(1);
  });
  it("rechaza abonos superiores al saldo sin crear un movimiento", async () => {
    await expect(executeOperation({ ...input, amount: "110" })).rejects.toThrow("supera la deuda");
    expect(tx.creditPayment.create).not.toHaveBeenCalled();
    expect(tx.cashMovement.create).not.toHaveBeenCalled();
  });
});
