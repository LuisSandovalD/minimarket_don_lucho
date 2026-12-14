import { describe, expect, it } from "vitest";
import { normalizeHeader, parseDecimal, suggestMapping } from "./config";
describe("import mapping",()=>{
  it("recognizes common Spanish headers",()=>expect(suggestMapping(["Código","Producto","PVP","Cantidad"], "products")).toEqual({Código:"sku",Producto:"name",PVP:"salePrice",Cantidad:"stock"}));
  it.each(["inventory", "sales"] as const)("accepts product names and legacy headers for %s", type => {
    expect(suggestMapping(["Producto", "SKU", "Código de barras"], type)).toEqual({
      Producto: "sku", SKU: "sku", "Código de barras": "sku"
    });
  });
  it("normalizes accents and spacing",()=>expect(normalizeHeader("  Descripción_Producto ")).toBe("descripcion producto"));
  it.each([["3.50","3.50"],["3,50","3.50"],["S/ 3.50","3.50"],["abc",null]])("parses %s",(input,expected)=>expect(parseDecimal(input)).toBe(expected));
});
