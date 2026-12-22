// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CreditPaymentDialog } from "./credit-actions";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const fetchMock = vi.fn();
const response = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ data }) });
const payment = (cashOpen = true) => render(<CreditPaymentDialog customerId="customer" name="Cliente de prueba" balance={10900} cashOpen={cashOpen}/>);
function open() { fireEvent.click(screen.getByRole("button", { name: "Pagar deuda" })); }
function enter(value: string) { fireEvent.change(screen.getByLabelText("Importe del abono (S/)"), { target: { value } }); }
function confirm() { return screen.getByRole("button", { name: "Confirmar abono" }); }
beforeEach(() => { fetchMock.mockReset(); refresh.mockReset(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("abonos de créditos", () => {
  it("requiere confirmación explícita, muestra el saldo real y actualiza al cerrar", async () => {
    fetchMock.mockResolvedValue(response({ amount: "100.00", balanceBefore: "109.00", balanceAfter: "9.00" }));
    payment(); open(); enter("100");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(/^S\/\s*9\.00$/)).toBeTruthy();
    fireEvent.click(confirm());
    await screen.findByRole("heading", { name: "Abono registrado" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ kind: "credit-payment", amount: "100.00", customerId: "customer", method: "CASH" });
    expect(screen.getByText("Saldo pendiente")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole("button", { name: "Cerrar" }).at(-1)!);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });
  it("bloquea un pago superior al saldo y permite elegir el pago total", () => {
    payment(); open(); enter("110");
    expect((confirm() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Pagar total" }));
    expect((screen.getByLabelText("Importe del abono (S/)") as HTMLInputElement).value).toBe("109.00");
    expect((confirm() as HTMLButtonElement).disabled).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("reintenta una respuesta incierta con exactamente la misma clave", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Sin conexión")).mockResolvedValueOnce(response({ amount: "100.00", balanceBefore: "109.00", balanceAfter: "9.00" }));
    payment(); open(); enter("100"); fireEvent.click(confirm());
    const retry = await screen.findByRole("button", { name: "Reintentar abono" });
    fireEvent.click(retry);
    await screen.findByRole("heading", { name: "Abono registrado" });
    expect(fetchMock.mock.calls[0][1].body).toBe(fetchMock.mock.calls[1][1].body);
  });
  it("deshabilita el pago si no hay una caja abierta", () => {
    payment(false);
    expect((screen.getByRole("button", { name: "Pagar deuda" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
