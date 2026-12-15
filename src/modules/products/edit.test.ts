import { describe, it, expect } from "vitest";
import { productEditSchema, productEditPermissions } from "./schemas";
const base = { id: "product", version: "2026-12-15T14:00:00.000Z" };
describe("edición de productos", () => {
  it("validates prices and refuses inventory or historical fields", () => {
    expect(productEditSchema.safeParse({...base,salePrice:"2.5000"}).success).toBe(true);
    for(const patch of [{salePrice:"-1"},{salePrice:"1.12345"},{salePrice:"10000000000"},{stock:"50"},{averageCost:"1"},{sku:"NEW"}]) expect(productEditSchema.safeParse({...base,...patch}).success).toBe(false);
  });
  it("enforces independent permissions for details, price and cost", () => {
    const details = productEditSchema.parse({...base,name:"Aceite vegetal"});
    const price = productEditSchema.parse({...base,salePrice:"2.50"});
    const cost = productEditSchema.parse({...base,purchasePrice:"1.25"});
    expect(productEditPermissions(details,["products.view","products.update"])).toBe(true);
    expect(productEditPermissions(price,["products.view","products.update"])).toBe(false);
    expect(productEditPermissions(price,["products.view","products.change_price"])).toBe(true);
    expect(productEditPermissions(cost,["products.view","products.change_price"])).toBe(false);
    expect(productEditPermissions(cost,["products.view","products.change_price","products.view_cost"])).toBe(true);
  });
});
