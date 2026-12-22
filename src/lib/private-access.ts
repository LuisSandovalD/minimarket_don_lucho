import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

export const DEVICE_COOKIE = "__Host-mdl_device";
export const DEVICE_PATH = "/device-access";
type HeaderReader = { get(name: string): string | null };
type Settings = Record<string, string | undefined>;

export function normalizeIp(raw: string) {
  const value = raw.trim();
  if (isIP(value) === 4) return value;
  if (isIP(value) === 6 && !value.includes("%")) {
    const canonical = new URL("http://[" + value + "]").hostname.slice(1, -1).toLowerCase();
    const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(canonical);
    if (mapped) {
      const a = parseInt(mapped[1], 16), b = parseInt(mapped[2], 16);
      return [a >> 8, a & 255, b >> 8, b & 255].join(".");
    }
    return canonical;
  }
  return null;
}

// Vercel overwrites this header at its trusted ingress. Do not trust arbitrary
// client forwarding headers on a self-hosted server.
export function trustedVercelIp(headers: HeaderReader, settings: Settings) {
  if (settings.VERCEL !== "1") return null;
  return normalizeIp(headers.get("x-forwarded-for") ?? "");
}

function mode(value: string | undefined) {
  return value === undefined || value === "" || value === "off" ? "off" : value === "enforce" ? "enforce" : "invalid";
}

export function networkAllowed(headers: HeaderReader, settings: Settings) {
  const state = mode(settings.PRIVATE_NETWORK_MODE);
  if (state === "off") return true;
  if (state === "invalid") return false;
  const entries = (settings.PRIVATE_ALLOWED_IPS ?? "").split(",").map(normalizeIp);
  const ip = trustedVercelIp(headers, settings);
  return !!ip && entries.length > 0 && entries.every(Boolean) && entries.includes(ip);
}

export function deviceRequired(settings: Settings) {
  return mode(settings.PRIVATE_DEVICE_MODE) !== "off";
}

export function deviceAllowed(token: string | undefined, settings: Settings) {
  const state = mode(settings.PRIVATE_DEVICE_MODE);
  if (state === "off") return true;
  if (state === "invalid" || settings.VERCEL !== "1" || !token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const hashes = (settings.PRIVATE_DEVICE_HASHES ?? "").split(",").map(v => v.trim().toLowerCase());
  if (!hashes.length || !hashes.every(v => /^[a-f0-9]{64}$/.test(v))) return false;
  const digest = createHash("sha256").update(token).digest();
  return hashes.reduce((found, hash) => timingSafeEqual(digest, Buffer.from(hash, "hex")) || found, false);
}

export function desktopMode(settings: Settings = process.env) {
  return settings.MDL_DESKTOP_MODE === "1" && settings.VERCEL !== "1";
}

export function desktopAllowed(headers: HeaderReader, settings: Settings = process.env) {
  const expected = settings.MDL_DESKTOP_TOKEN;
  const actual = headers.get("x-mdl-desktop") ?? "";
  if (!desktopMode(settings) || !expected || !/^[a-f0-9]{64}$/.test(expected) || !/^[a-f0-9]{64}$/.test(actual)) return false;
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(actual, "hex"));
}

export function privateAccessAllowed(headers: HeaderReader, token: string | undefined, settings: Settings = process.env) {
  if (desktopMode(settings)) return desktopAllowed(headers, settings);
  return networkAllowed(headers, settings) && deviceAllowed(token, settings);
}

