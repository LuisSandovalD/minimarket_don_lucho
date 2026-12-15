import { describe,it,expect } from "vitest";
import { displayLabel } from "./display-labels";
import { auditPagination,auditPageLinks } from "@/modules/audit/pagination";
describe("presentación en español",()=>{
  it("translates states, payment and movement types",()=>{
    expect(displayLabel("COMPLETED")).toBe("Completada");
    expect(displayLabel("CREDIT_PENDING")).toBe("Crédito pendiente");
    expect(displayLabel("CONFIRMED")).toBe("Confirmada");
    expect(displayLabel("CASH")).toBe("Efectivo");
    expect(displayLabel("INITIAL_STOCK")).toBe("Stock inicial");
    expect(displayLabel("WEIGHT")).toBe("Peso");
    expect(displayLabel("UNKNOWN_STATE")).toBe("Sin clasificar");
  });
  it("paginates all audit events, including empty and out-of-range pages",()=>{
    expect(auditPagination("2",201)).toEqual({page:2,totalPages:9,skip:25,take:25,first:26,last:50});
    expect(auditPagination("999",201)).toMatchObject({page:9,first:201,last:201});
    expect(auditPagination("NaN",0)).toMatchObject({page:1,totalPages:1,first:0,last:0});
    expect(auditPageLinks(5,12)).toEqual([1,4,5,6,12]);
  });
});
