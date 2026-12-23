import { createHash, randomBytes, randomInt } from "node:crypto";

export const DEVICE_AUTH_SCHEME = "Device";
// Electron 1.0.7 used Bearer for the same device credential. Keep installed clients compatible.
const LEGACY_DEVICE_AUTH_SCHEME = "Bearer";

export function hashDeviceToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createDeviceToken() {
  return randomBytes(32).toString("base64url");
}

export function createPairingCode() {
  return randomInt(0, 100_000_000).toString().padStart(8, "0");
}

export function hashPairingCode(code: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET no está configurado de forma segura.");
  return createHash("sha256").update(`${secret}:${code}`).digest("hex");
}

export function bearerToken(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if ((scheme !== DEVICE_AUTH_SCHEME && scheme !== LEGACY_DEVICE_AUTH_SCHEME) || !token || rest.length || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return token;
}
