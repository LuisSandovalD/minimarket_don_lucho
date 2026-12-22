// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CreditPaymentDialog, CreditScheduleDialog } from "./credit-actions";

const { refresh, success, error } = vi.hoisted(() => ({ refresh: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("sonner", () => ({ toast: { success, error } }));
const fetchMock = vi.fn();
const response = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ data }) });
const failed = (message: string) => ({ ok: false, status: 400, json: async () => ({ message }) });
const receipt = { amount: "100.00", balanceBefore: "109.00", balanceAfter: "9.00" };
const payment = (cashOpen = true) => render(<CreditPaymentDialog customerId="customer" name="Cliente de prueba" balance={10900} cashOpen={cashOpen}/>);
function open() { fireEvent.click(screen.getByRole("button", { name: "Pagar deuda" })); }
function enter(value: string) { fireEvent.change(screen.getByLabelText("Importe del abono (S/)"), { target: { value } }); }
function confirm() { return screen.getByRole("button", { name: "Confirmar abono" }); }
async function expectClosed() { await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull()); }
beforeEach(() => {
  fetchMock.mockReset(); refresh.mockReset(); success.mockReset(); error.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("abonos de créditos", () => {
  it("requiere confirmación, muestra el saldo en el toast, cierra y actualiza", async () => {
    fetchMock.mockResolvedValue(response(receipt));
    payment(); open(); enter("100");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(/^S\/\s*9\.00$/)).toBeTruthy();
    fireEvent.click(confirm());
    await expectClosed();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ kind: "credit-payment", amount: "100.00", customerId: "customer", method: "CASH" });
    expect(success).toHaveBeenCalledTimes(1);
    expect(success).toHaveBeenCalledWith("Abono registrado correctamente.", { description: expect.stringMatching(/Saldo pendiente: S\/\s*9\.00/) });
    expect(success.mock.invocationCallOrder[0]).toBeLessThan(refresh.mock.invocationCallOrder[0]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it("bloquea un pago superior al saldo y permite elegir el pago total", () => {
    payment(); open(); enter("110");
    expect((confirm() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Pagar total" }));
    expect((screen.getByLabelText("Importe del abono (S/)") as HTMLInputElement).value).toBe("109.00");
    expect((confirm() as HTMLButtonElement).disabled).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("no cierra mientras el pago no esté confirmado ni permite doble envío", async () => {
    let finish!: (value: ReturnType<typeof response>) => void;
    fetchMock.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    payment(); open(); enter("100");
    const button = confirm();
    fireEvent.click(button); fireEvent.click(button);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(success).not.toHaveBeenCalled();
    finish(response(receipt));
    await expectClosed();
  });
  it("conserva el formulario si falla una validación del servidor", async () => {
    fetchMock.mockResolvedValue(failed("El abono supera la deuda pendiente."));
    payment(); open(); enter("100"); fireEvent.click(confirm());
    await waitFor(() => expect(error).toHaveBeenCalledWith("El abono supera la deuda pendiente."));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect((screen.getByLabelText("Importe del abono (S/)") as HTMLInputElement).value).toBe("100");
    expect(success).not.toHaveBeenCalled(); expect(refresh).not.toHaveBeenCalled();
  });
  it("reintenta una respuesta incierta con exactamente la misma clave", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Sin conexión")).mockResolvedValueOnce(response(receipt));
    payment(); open(); enter("100"); fireEvent.click(confirm());
    const retry = await screen.findByRole("button", { name: "Reintentar abono" });
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(success).not.toHaveBeenCalled();
    fireEvent.click(retry);
    await expectClosed();
    expect(fetchMock.mock.calls[0][1].body).toBe(fetchMock.mock.calls[1][1].body);
    expect(success).toHaveBeenCalledTimes(1);
  });
  it("deshabilita el pago si no hay una caja abierta", () => {
    payment(false);
    expect((screen.getByRole("button", { name: "Pagar deuda" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("calendario de cobro", () => {
  function openSchedule() {
    render(<CreditScheduleDialog customerId="customer" name="Cliente de prueba" frequency="SEMIMONTHLY"/>);
    fireEvent.click(screen.getByRole("button", { name: "Calendario" }));
  }
  it("muestra confirmación y cierra al guardar correctamente", async () => {
    fetchMock.mockResolvedValue(response({ frequency: "SEMIMONTHLY", assigned: 2 }));
    openSchedule();
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Guardar calendario" }));
    await expectClosed();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ customerId: "customer", frequency: "SEMIMONTHLY" });
    expect(success).toHaveBeenCalledWith("Calendario guardado correctamente.", { description: "Se asignó fecha a 2 fiado(s) pendiente(s)." });
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it("mantiene el calendario abierto si no se guarda", async () => {
    fetchMock.mockResolvedValue(failed("Cliente no disponible."));
    openSchedule(); fireEvent.click(screen.getByRole("button", { name: "Guardar calendario" }));
    await waitFor(() => expect(error).toHaveBeenCalledWith("Cliente no disponible."));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(success).not.toHaveBeenCalled(); expect(refresh).not.toHaveBeenCalled();
  });
});
