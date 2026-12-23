import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

const localToken = "f".repeat(64);
const token = "a".repeat(43);
function req(path: string, headers: Record<string, string> = {}) {
  return new NextRequest("https://minimarket.example" + path, { method: "POST", headers });
}
beforeEach(() => {
  vi.stubEnv("MDL_DESKTOP_MODE", "0");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("PRIVATE_NETWORK_MODE", "enforce");
  vi.stubEnv("PRIVATE_ALLOWED_IPS", "203.0.113.12");
  vi.stubEnv("PRIVATE_DEVICE_MODE", "enforce");
  vi.stubEnv("PRIVATE_DEVICE_HASHES", "0".repeat(64));
});
afterEach(() => vi.unstubAllEnvs());

describe("Proxy de sincronización", () => {
  it("conserva el filtro IP incluso con una credencial de dispositivo", async () => {
    const result = await proxy(req("/api/v1/sync/ack", { "x-forwarded-for": "203.0.113.13", authorization: `Device ${token}` }));
    expect(result.status).toBe(403);
    expect(await result.json()).toMatchObject({ code: "NETWORK_DENIED" });
  });
  it("deja llegar la solicitud nativa al handler que verifica el token; no exige cookie del navegador", async () => {
    const result = await proxy(req("/api/v1/sync/ack", { "x-forwarded-for": "203.0.113.12", authorization: `Bearer ${token}` }));
    expect(result.headers.get("x-middleware-next")).toBe("1");
  });
  it("no permite usar un encabezado Device para saltar el acceso privado en administración", async () => {
    const result = await proxy(req("/api/v1/sync/pairing", { "x-forwarded-for": "203.0.113.12", authorization: `Device ${token}` }));
    expect(result.status).toBe(403);
    expect(await result.json()).toMatchObject({ code: "DEVICE_DENIED" });
  });
  it("permite el enlace interno sin Origin pero bloquea el token inválido", async () => {
    vi.stubEnv("MDL_DESKTOP_MODE", "1");
    vi.stubEnv("VERCEL", "0");
    vi.stubEnv("MDL_DESKTOP_TOKEN", localToken);
    const result = await proxy(req("/api/desktop-sync/link", { "x-mdl-desktop": localToken }));
    expect(result.headers.get("x-middleware-next")).toBe("1");
    const blocked = await proxy(req("/api/desktop-sync/link", { "x-mdl-desktop": "a".repeat(64) }));
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toMatchObject({ code: "DESKTOP_DENIED" });
  });
});
