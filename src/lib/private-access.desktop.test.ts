import { describe, expect, it } from "vitest";
import { desktopAllowed, desktopMode, privateAccessAllowed } from "./private-access";

const token = "a".repeat(64);
const desktop = { MDL_DESKTOP_MODE: "1", MDL_DESKTOP_TOKEN: token };
const headers = (secret: string | null) => new Headers(secret ? { "X-MDL-Desktop": secret } : {});

describe("acceso local de escritorio", () => {
  it("mantiene el modo web por defecto y en Vercel", () => {
    expect(desktopMode({})).toBe(false);
    expect(desktopMode({ ...desktop, VERCEL: "1" })).toBe(false);
    expect(privateAccessAllowed(headers(null), undefined, {})).toBe(true);
    expect(privateAccessAllowed(headers(token), undefined, { ...desktop, VERCEL: "1", PRIVATE_DEVICE_MODE: "enforce" })).toBe(false);
  });
  it("exige un token de longitud y valor exactos", () => {
    expect(desktopAllowed(headers(token), desktop)).toBe(true);
    expect(privateAccessAllowed(headers(token), undefined, desktop)).toBe(true);
    for (const invalid of [null, "a", "g".repeat(64), "b".repeat(64)]) {
      expect(privateAccessAllowed(headers(invalid), undefined, desktop)).toBe(false);
    }
    expect(desktopAllowed(headers(token), { MDL_DESKTOP_MODE: "1" })).toBe(false);
    expect(desktopAllowed(headers(token), {})).toBe(false);
  });
});
