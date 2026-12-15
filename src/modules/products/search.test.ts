import { describe, expect, it } from "vitest";
import { rankProducts } from "./search";
const products = [
  { id: "1", name: "Coca-Cola 500 ml", sku: "DL-001", barcodes: [{ code: "775000000001" }] },
  { id: "2", name: "Café molido 200 g", sku: "DL-002" },
  { id: "3", name: "Aceite vegetal 900 ml", sku: "DL-003" },
  { id: "4", name: "Coca-Cola 2 L", sku: "DL-004" },
  { id: "5", name: "Cola para madera", sku: "DL-005" }
];
const ids = (query: string) => rankProducts(query, products, 30).map(p => p.id);
describe("búsqueda inteligente", () => {
  it("recognizes spacing, hyphens, joined words and repeated terms", () => {
    for (const query of ["coca cola", "coca-cola", "cocacola", "cola cola"]) expect(ids(query)).toContain("1");
  });
  it("recognizes accents, reversed words and small typos", () => {
    expect(ids("cafe molido")[0]).toBe("2");
    expect(ids("500 coca")[0]).toBe("1");
    expect(ids("cocca cola")).toEqual(expect.arrayContaining(["1", "4"]));
  });
  it("prioritizes exact codes and respects numeric terms", () => {
    expect(ids("DL001")[0]).toBe("1");
    expect(ids("775000000001")).toEqual(["1"]);
    expect(ids("coca 500")).toEqual(["1"]);
    expect(ids("coca 999")).toEqual([]);
  });
  it("does not show irrelevant results for empty or unrelated searches", () => {
    expect(ids("")).toEqual([]);
    expect(ids("zzzzzzzz")).toEqual([]);
  });
});
