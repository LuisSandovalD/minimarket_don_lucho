import { describe, it, expect } from "vitest";
import { customerSearchWhere, presentCustomer } from "./search";
describe("búsqueda de clientes", () => {
  it("matches each token across names, surnames and documents without inactive customers", () => {
    const where=customerSearchWhere("  Pérez   Ana ");
    expect(where.active).toBe(true);
    expect(where.deletedAt).toBeNull();
    expect(where.AND).toEqual([
      expect.objectContaining({OR:expect.arrayContaining([{lastName:{contains:"Pérez",mode:"insensitive"}}])}),
      expect.objectContaining({OR:expect.arrayContaining([{firstName:{contains:"Ana",mode:"insensitive"}}])})
    ]);
    expect(customerSearchWhere("00123456").AND).toEqual([expect.objectContaining({OR:expect.arrayContaining([{dni:{startsWith:"00123456"}}])})]);
  });
  it("only presents fields required to select a customer", () => {
    expect(presentCustomer({id:"c1",firstName:"Ana",lastName:"Pérez",legalName:null,general:false,dni:"00000000",ruc:null})).toEqual({id:"c1",name:"Ana Pérez",general:false,dni:"00000000",ruc:""});
  });
});
