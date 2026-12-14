// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DashboardPeriodFilter } from "./dashboard-period-filter";

const month = { from: "2026-11-01", to: "2026-11-20", today: "2026-11-20", monthStart: "2026-11-01" };

afterEach(cleanup);

describe("DashboardPeriodFilter", () => {
  it("shows the month selector at first and reveals the date fields on request", () => {
    render(<DashboardPeriodFilter {...month} mode="month" />);
    expect(screen.getByRole("combobox", { name: "Mes" }).textContent).toMatch(/noviembre/i);
    expect(screen.getByRole("spinbutton", { name: "Año" }).getAttribute("value")).toBe("2026");
    expect(screen.queryByRole("form", { name: "Rango personalizado" })).toBeNull();

    const button = screen.getByRole("button", { name: "Personalizado" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(button);

    const range = screen.getByRole("form", { name: "Rango personalizado" });
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(new FormData(range as HTMLFormElement).get("desde")).toBe("2026-11-01");
    expect(new FormData(range as HTMLFormElement).get("hasta")).toBe("2026-11-20");

    fireEvent.click(button);
    expect(screen.queryByRole("form", { name: "Rango personalizado" })).toBeNull();
  });

  it("opens the form with the active custom dates", () => {
    render(<DashboardPeriodFilter {...month} from="2026-10-01" to="2026-10-07" mode="custom" />);
    expect(screen.getByLabelText("Desde").getAttribute("value")).toBe("2026-10-01");
    expect(screen.getByLabelText("Hasta").getAttribute("value")).toBe("2026-10-07");
    expect(screen.getByRole("button", { name: "Personalizado" }).getAttribute("aria-expanded")).toBe("true");
  });
});
