import { desktopAllowed } from "@/lib/private-access";
import { bearerToken } from "@/modules/sync/crypto";

// Only these endpoints authenticate independently of browser cookies. Never
// extend this exception to session-based management or general business APIs.
const cloudDeviceRoutes: Record<string, string> = {
  "/api/v1/sync/status": "GET",
  "/api/v1/sync/replica/snapshot": "GET",
  "/api/v1/sync/replica/commit": "POST",
  "/api/v1/sync/replica/transfer": "POST",
  "/api/v1/sync/bootstrap": "GET",
  "/api/v1/sync/pull": "GET",
  "/api/v1/sync/push": "POST",
  "/api/v1/sync/ack": "POST",
  "/api/v1/sync/credentials/renew": "POST",
};
const localDeviceRoutes: Record<string, string> = {
  "/api/desktop-sync/status": "GET",
  "/api/desktop-sync/replica/pending": "GET",
  "/api/desktop-sync/replica/prepare": "POST",
  "/api/desktop-sync/replica/complete": "POST",
  "/api/desktop-sync/replica/discard": "POST",
  "/api/desktop-sync/outbox": "GET",
  "/api/desktop-sync/outbox/ack": "POST",
  "/api/desktop-sync/link": "POST",
  "/api/desktop-sync/pull": "POST",
  "/api/desktop-sync/authorize": "POST",
};

function nativeRequest(request: Request) {
  return !request.headers.has("origin") && !request.headers.has("referer") && !request.headers.has("sec-fetch-site");
}

export function nativeCloudSyncRequest(request: Request) {
  if (!nativeRequest(request)) return false;
  const path = new URL(request.url).pathname;
  if (path === "/api/v1/sync/devices/link" && request.method === "POST") {
    return request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() === "application/json";
  }
  return cloudDeviceRoutes[path] === request.method && Boolean(bearerToken(request));
}

export function nativeLocalSyncRequest(request: Request, settings: Record<string, string | undefined> = process.env) {
  return nativeRequest(request) && localDeviceRoutes[new URL(request.url).pathname] === request.method && desktopAllowed(request.headers, settings);
}
