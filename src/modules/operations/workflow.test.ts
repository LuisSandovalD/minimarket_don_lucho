import { describe, expect, it } from "vitest";
import { purchaseBatchSchema, saleTotal, validPositive } from "./workflow";
const row = { kind: "purchase", key: "00000000-0000-4000-8000-000000000001", reason: "Compra", supplierId: "supplier", productId: "p1", quantity: "2", amount: "1.50", method: "CASH" };
describe("transaction workflows", () => {
  it("validates every purchase line before writing", () => {
    expect(purchaseBatchSchema.safeParse({ kind: "purchase-batch", items: [row] }).success).toBe(true);
    expect(purchaseBatchSchema.safeParse({ kind: "purchase-batch", items: [row, { ...row, productId: "p2", amount: "0" }] }).success).toBe(false);
    expect(purchaseBatchSchema.safeParse({ kind: "purchase-batch", items: [row, row] }).success).toBe(false);
  });
  it("checks positive quantities and supported precision", () => {
    expect(validPositive(1.1234, 4)).toBe(true);
    expect(validPositive(1.12345, 4)).toBe(false);
    expect(validPositive(0, 2)).toBe(false);
  });
  it("adds rounded line amounts, matching sale subtotals", () => {
    expect(saleTotal([{ quantity: 1, unitPrice: 0.335 }, { quantity: 1, unitPrice: 0.335 }])).toBe(0.68);
  });
});
