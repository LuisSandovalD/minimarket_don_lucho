import { describe, expect, it } from "vitest";
import { profileNameSchema, profilePasswordSchema } from "./schemas";
import { describeSession } from "./session-display";

describe("profile validation", () => {
  it("normalizes full names without losing accents or surnames", () => {
    expect(profileNameSchema.parse({ name: "  María  José Núñez  ", role: "ADMIN" })).toEqual({ name: "María José Núñez" });
  });
  it("rejects empty or unsafe names", () => {
    for (const name of [" ", "<script>", "123"]) expect(profileNameSchema.safeParse({ name }).success).toBe(false);
  });
  it("requires matching strong new passwords", () => {
    const valid = { current: "old", password: "NuevaClave123!", confirmation: "NuevaClave123!" };
    expect(profilePasswordSchema.safeParse(valid).success).toBe(true);
    expect(profilePasswordSchema.safeParse({ ...valid, confirmation: "different" }).success).toBe(false);
    expect(profilePasswordSchema.safeParse({ ...valid, password: "weak", confirmation: "weak" }).success).toBe(false);
  });
});

describe("session presentation", () => {
  it("recognizes Edge instead of Chrome and Windows instead of mobile", () => {
    expect(describeSession("Mozilla/5.0 (Windows NT 10.0) Chrome/159.0 Safari/537.36 Edg/159.0")).toEqual({ device: "Windows", browser: "Microsoft Edge", mobile: false });
  });
  it("recognizes Safari on iPhone and handles missing metadata", () => {
    expect(describeSession("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7) Version/18.0 Mobile/15E148 Safari/604.1")).toEqual({ device: "iPhone", browser: "Safari", mobile: true });
    expect(describeSession(null)).toEqual({ device: "Dispositivo desconocido", browser: "Navegador desconocido", mobile: false });
  });
});
