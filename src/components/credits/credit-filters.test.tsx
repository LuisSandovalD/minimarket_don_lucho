// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { CreditFilters } from "./credit-filters";

afterEach(cleanup);
describe("filtros del módulo de créditos", () => {
  it("envía todos los filtros con los controles reutilizados y los sincroniza al navegar", () => {
    const { container, rerender } = render(<CreditFilters filters={{ q: "María", status: "overdue", frequency: "MONTH_END", sort: "due" }}/>);
    const values = () => Object.fromEntries(new FormData(container.querySelector("form")!));
    expect(values()).toEqual({ q: "María", status: "overdue", frequency: "MONTH_END", sort: "due" });
    rerender(<CreditFilters filters={{ q: "", status: "today", frequency: "all", sort: "debt" }}/>);
    expect(values()).toEqual({ q: "", status: "today", frequency: "all", sort: "debt" });
  });
});
