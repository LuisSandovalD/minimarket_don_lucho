import { describe, expect, it, vi, afterEach } from "vitest";
import { dniLookupRequest, fetchDniIdentity, parseDniIdentity } from "./dni";

const fictitious = { success: true, data: { dni: "00000000", nombres: "PERSONA DE PRUEBA", apellido_paterno: "EJEMPLO", apellido_materno: "FICTICIO", ruc: "ignored" } };
afterEach(() => vi.unstubAllGlobals());
describe("DNI lookup", () => {
  it("requires eight digits and explicit authorization", () => {
    expect(dniLookupRequest.safeParse({ dni: "00000000", authorized: true }).success).toBe(true);
    expect(dniLookupRequest.safeParse({ dni: "123", authorized: true }).success).toBe(false);
    expect(dniLookupRequest.safeParse({ dni: "00000000", authorized: false }).success).toBe(false);
  });
  it("returns only necessary names, preserving leading zeroes", () => {
    expect(parseDniIdentity(fictitious, "00000000")).toEqual({ firstName: "PERSONA DE PRUEBA", lastName: "EJEMPLO FICTICIO" });
    expect(() => parseDniIdentity(fictitious, "11111111")).toThrow();
  });
  it("uses bearer authentication without caching", async () => {
    const fetcher = vi.fn(async () => Response.json(fictitious));
    vi.stubGlobal("fetch", fetcher);
    await expect(fetchDniIdentity("00000000", "fake-token")).resolves.toEqual({ firstName: "PERSONA DE PRUEBA", lastName: "EJEMPLO FICTICIO" });
    expect(fetcher).toHaveBeenCalledWith("https://api.endpoint.pe/v1/dni/00000000", expect.objectContaining({ cache: "no-store", headers: { Authorization: "Bearer fake-token", Accept: "application/json" } }));
  });
  it("supports manual fallback when credits are exhausted", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 402 })));
    await expect(fetchDniIdentity("00000000", "fake-token")).rejects.toMatchObject({ code: "DNI_CREDITS" });
  });
});
