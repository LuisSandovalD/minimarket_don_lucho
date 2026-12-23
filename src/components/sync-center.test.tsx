// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SyncCenter } from "./sync-center";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const unlinked = {
  linked: false, running: false, cloudConnected: false, localConnected: true,
  device: null, pendingUpload: 0, pendingApply: 0, conflicts: 0, lastSync: null,
  lastError: null, history: [],
};

function stubDesktop() {
  const api = {
    getStatus: vi.fn().mockResolvedValue(unlinked),
    link: vi.fn().mockResolvedValue({ ...unlinked, linked: true, cloudConnected: true, device: "test-device" }),
    syncNow: vi.fn(),
    onStatus: vi.fn(() => vi.fn()),
  };
  vi.stubGlobal("mdlDesktop", { sync: api });
  return api;
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Centro de sincronización por plataforma", () => {
  it("genera un código real desde la API en la web y no pide introducirlo", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true, data: { code: "00123456", expiresAt: new Date(Date.now() + 60_000).toISOString() } }) });
    vi.stubGlobal("fetch", fetchMock);
    render(<SyncCenter desktop={false} canManageDevices />);
    expect(screen.queryByLabelText("Código de vinculación de 8 dígitos")).toBeNull();
    expect(screen.queryByRole("button", { name: "Sincronizar ahora" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Generar código de vinculación" }));
    expect(await screen.findByText("00123456")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/sync/pairing", expect.objectContaining({ method: "POST", credentials: "same-origin" }));
    expect(screen.getByRole("button", { name: "Copiar código" })).toBeTruthy();
  });

  it("no muestra el generador a usuarios sin el permiso requerido", () => {
    render(<SyncCenter desktop={false} canManageDevices={false} />);
    expect(screen.queryByRole("button", { name: "Generar código de vinculación" })).toBeNull();
    expect(screen.getByText(/No tienes permiso/)).toBeTruthy();
  });

  it("muestra el error de la API sin inventar un código", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({ success: false, message: "Acceso denegado." }) }));
    render(<SyncCenter desktop={false} canManageDevices />);
    fireEvent.click(screen.getByRole("button", { name: "Generar código de vinculación" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Acceso denegado.");
    expect(screen.queryByRole("button", { name: "Copiar código" })).toBeNull();
  });

  it("en escritorio solo recibe ocho dígitos y llama al IPC existente", async () => {
    const api = stubDesktop();
    render(<SyncCenter desktop canManageDevices />);
    const input = await screen.findByLabelText("Código de vinculación de 8 dígitos");
    const link = screen.getByRole("button", { name: "Vincular" }) as HTMLButtonElement;
    expect(link.disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Generar código de vinculación" })).toBeNull();
    fireEvent.change(input, { target: { value: "abc00123456" } });
    expect((input as HTMLInputElement).value).toBe("00123456");
    expect(link.disabled).toBe(false);
    fireEvent.click(link);
    await waitFor(() => expect(api.link).toHaveBeenCalledWith("00123456"));
    expect(await screen.findByText("test-device")).toBeTruthy();
    expect(screen.queryByLabelText("Código de vinculación de 8 dígitos")).toBeNull();
  });

  it("no ofrece generar códigos desde un escritorio sin el puente de Electron", async () => {
    render(<SyncCenter desktop canManageDevices />);
    expect((await screen.findByRole("alert")).textContent).toContain("Electron");
    expect(screen.queryByRole("button", { name: "Generar código de vinculación" })).toBeNull();
  });
});
