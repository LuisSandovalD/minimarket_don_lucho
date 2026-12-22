import { NextRequest, NextResponse } from "next/server";
import { privateAccessResponse } from "@/lib/private-access-response";
import { DEVICE_PATH, deviceRequired, trustedVercelIp } from "@/lib/private-access";

const protectedPaths = ["/dashboard", "/pos", "/products", "/inventory", "/sales", "/customers", "/credits", "/purchases", "/cash", "/expenses", "/finance", "/operations", "/reports", "/audit", "/settings", "/users", "/manage", "/management", "/imports", "/profile"];
const MAX_REQUEST_BYTES = 6 * 1024 * 1024;
const buckets = new Map<string, { count: number; resetAt: number }>();

function ip(request: NextRequest) {
  return trustedVercelIp(request.headers, process.env) ?? "unknown";
}

function burstAllowed(key: string, limit: number, windowMs = 60000) {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) { buckets.set(key, { count: 1, resetAt: now + windowMs }); return true; }
  current.count += 1;
  if (buckets.size > 5000) for (const [k, value] of buckets) if (value.resetAt <= now) buckets.delete(k);
  return current.count <= limit;
}

function verifiedSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  try {
    const candidate = origin || (referer ? new URL(referer).origin : null);
    if (!candidate) return false;
    const configured = process.env.APP_URL ? new URL(process.env.APP_URL).origin : null;
    return candidate === request.nextUrl.origin || candidate === configured;
  } catch { return false; }
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const method = request.method.toUpperCase();
  const unsafe = !["GET", "HEAD", "OPTIONS"].includes(method);
  const isApi = path.startsWith("/api/") || path === "/api";
  if (path === DEVICE_PATH && unsafe && !burstAllowed(ip(request) + ":device", 20)) return NextResponse.json({success:false,message:"Demasiados intentos. Intenta nuevamente más tarde."},{status:429,headers:{"Retry-After":"60","Cache-Control":"no-store"}});
  const privateResponse = await privateAccessResponse(request);
  if (privateResponse) return privateResponse;

  if (isApi) {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) return NextResponse.json({ success: false, code: "PAYLOAD_TOO_LARGE", message: "Solicitud demasiado grande." }, { status: 413, headers: { "cache-control": "no-store" } });
    const syncApi = path.startsWith("/api/v1/sync/");
    const deviceRequest = /^Device [A-Za-z0-9_-]{43}$/.test(request.headers.get("authorization") ?? "");
    const pairingRequest = path === "/api/v1/sync/devices/link";
    if (unsafe && !(syncApi && (deviceRequest || pairingRequest)) && (request.headers.get("sec-fetch-site") === "cross-site" || !verifiedSameOrigin(request))) return NextResponse.json({ success: false, code: "INVALID_ORIGIN", message: "Origen no autorizado." }, { status: 403, headers: { "cache-control": "no-store" } });
    const limit = unsafe ? 60 : 240;
    if (!burstAllowed(`${ip(request)}:${unsafe ? "write" : "read"}`, limit)) return NextResponse.json({ success: false, code: "RATE_LIMITED", message: "Demasiadas solicitudes. Intenta nuevamente en un minuto." }, { status: 429, headers: { "retry-after": "60", "cache-control": "no-store" } });
  }

  const protectedRoute = protectedPaths.some(prefix => path === prefix || path.startsWith(`${prefix}/`));
  const hasSession = Boolean(request.cookies.get("mdl_session")?.value);
  if (protectedRoute && !hasSession) return NextResponse.redirect(new URL("/login", request.url));
  if (path === "/login" && hasSession) return NextResponse.redirect(new URL("/dashboard", request.url));

  const response = NextResponse.next();
  if (isApi || protectedRoute || process.env.PRIVATE_NETWORK_MODE === "enforce" || deviceRequired(process.env)) response.headers.set("cache-control", "private, no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
