import { describe, expect, it } from "vitest";
import { nativeCloudSyncRequest, nativeLocalSyncRequest } from "./sync-request";

const token = "a".repeat(43);
const localToken = "b".repeat(64);
const desktopEnv = { MDL_DESKTOP_MODE: "1", MDL_DESKTOP_TOKEN: localToken, VERCEL: "0" };
function req(path: string, method: string, headers: Record<string, string> = {}) {
  return new Request("https://example.test" + path, { method, headers });
}

describe("Excepciones de origen limitadas a clientes nativos", () => {
  it.each(["Device", "Bearer"])("permite el esquema %s únicamente en rutas de dispositivo", scheme => {
    const auth = { authorization: `${scheme} ${token}` };
    expect(nativeCloudSyncRequest(req("/api/v1/sync/ack", "POST", auth))).toBe(true);
    expect(nativeCloudSyncRequest(req("/api/v1/sync/push", "POST", auth))).toBe(true);
    expect(nativeCloudSyncRequest(req("/api/v1/sync/replica/transfer", "POST", auth))).toBe(true);
    expect(nativeCloudSyncRequest(req("/api/v1/sync/replica/transfer", "GET", auth))).toBe(false);
    expect(nativeCloudSyncRequest(req("/api/v1/sync/replica/transfer", "POST"))).toBe(false);
    expect(nativeCloudSyncRequest(req("/api/v1/sync/pairing", "POST", auth))).toBe(false);
    expect(nativeCloudSyncRequest(req("/api/v1/sync/devices/abc", "PATCH", auth))).toBe(false);
    expect(nativeCloudSyncRequest(req("/api/v1/sync/conflicts", "GET", auth))).toBe(false);
    expect(nativeCloudSyncRequest(req("/api/sales", "POST", auth))).toBe(false);
  });
  it("permite vinculación JSON nativa pero no formularios sin origen", () => {
    expect(nativeCloudSyncRequest(req("/api/v1/sync/devices/link", "POST", { "content-type": "application/json" }))).toBe(true);
    expect(nativeCloudSyncRequest(req("/api/v1/sync/devices/link", "POST", { "content-type": "text/plain" }))).toBe(false);
    expect(nativeCloudSyncRequest(req("/api/v1/sync/devices/link", "POST", { "content-type": "application/json", "sec-fetch-site": "cross-site" }))).toBe(false);
  });
  it("no permite tráfico de navegador de otro origen, ni credenciales inválidas", () => {
    expect(nativeCloudSyncRequest(req("/api/v1/sync/ack", "POST", { authorization: `Device ${token}`, origin: "https://other.test" }))).toBe(false);
    expect(nativeCloudSyncRequest(req("/api/v1/sync/ack", "POST", { authorization: "Bearer bad" }))).toBe(false);
  });
  it("permite las POST locales de Electron con token válido y modo escritorio", () => {
    const headers = { "x-mdl-desktop": localToken };
    expect(nativeLocalSyncRequest(req("/api/desktop-sync/link", "POST", headers), desktopEnv)).toBe(true);
    expect(nativeLocalSyncRequest(req("/api/desktop-sync/outbox/ack", "POST", headers), desktopEnv)).toBe(true);
    expect(nativeLocalSyncRequest(req("/api/desktop-sync/pull", "POST", headers), desktopEnv)).toBe(true);
    expect(nativeLocalSyncRequest(req("/api/desktop-sync/authorize", "POST", headers), desktopEnv)).toBe(true);
    expect(nativeLocalSyncRequest(req("/api/sales", "POST", headers), desktopEnv)).toBe(false);
    expect(nativeLocalSyncRequest(req("/api/desktop-sync/link", "POST", headers), { ...desktopEnv, VERCEL: "1" })).toBe(false);
    expect(nativeLocalSyncRequest(req("/api/desktop-sync/link", "POST", { "x-mdl-desktop": "c".repeat(64) }), desktopEnv)).toBe(false);
    expect(nativeLocalSyncRequest(req("/api/desktop-sync/link", "POST", {...headers, "sec-fetch-site": "cross-site"}), desktopEnv)).toBe(false);
  });
});
