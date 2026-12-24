import { NextRequest, NextResponse } from "next/server";
import { nativeCloudSyncRequest, nativeMobileRequest } from "./sync-request";
import { DEVICE_COOKIE, DEVICE_PATH, deviceAllowed, deviceRequired, networkAllowed, desktopMode, desktopAllowed } from "./private-access";

const noStore = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" };

function page(title: string, description: string, form = false, status = 403) {
  return new NextResponse(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Acceso privado</title><style>html{color-scheme:light dark}body{margin:0;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;background:Canvas;color:CanvasText}main{box-sizing:border-box;width:min(92vw,460px);padding:2rem;border:1px solid GrayText;border-radius:16px}h1{font-size:1.4rem}p{line-height:1.6}label{display:block;margin-top:1.5rem}input,button{box-sizing:border-box;width:100%;padding:.8rem;margin-top:.5rem;border:1px solid GrayText;border-radius:8px;font:inherit}button{cursor:pointer}</style></head><body><main><small>Minimarket Don Lucho</small><h1>${title}</h1><p>${description}</p>${form?'<form method="post" action="/device-access"><label for="key">Clave de autorización</label><input id="key" name="key" type="password" required minlength="43" maxlength="43" autocomplete="off" spellcheck="false"><button type="submit">Autorizar navegador</button></form>':""}</main></body></html>`, { status, headers: { ...noStore, "Content-Type": "text/html; charset=utf-8" } });
}

function deny(request: NextRequest, code: string) {
  if (request.nextUrl.pathname.startsWith("/api/") || request.nextUrl.pathname === "/api" || !["GET","HEAD"].includes(request.method)) {
    return NextResponse.json({success:false,code,message:"Acceso restringido."},{status:403,headers:noStore});
  }
  return page("Acceso restringido","Este sistema es privado. Conéctate a la red autorizada y contacta con el administrador.");
}

export async function privateAccessResponse(request: NextRequest) {
  if (desktopMode()) return desktopAllowed(request.headers) ? null : deny(request, "DESKTOP_DENIED");
  if (!networkAllowed(request.headers, process.env)) return deny(request,"NETWORK_DENIED");
  // Native clients prove authorization with the pairing code or device token in
  // their route handlers; the private network restriction above still applies.
  if (nativeCloudSyncRequest(request) || nativeMobileRequest(request)) return null;
  const enabled = deviceRequired(process.env);
  const authorized = deviceAllowed(request.cookies.get(DEVICE_COOKIE)?.value, process.env);
  const path = request.nextUrl.pathname;
  if (path === DEVICE_PATH) {
    if (!enabled || authorized) return NextResponse.redirect(new URL("/login",request.url),303);
    if (request.method === "GET" || request.method === "HEAD") return page("Autorizar navegador","Introduce la clave individual que te entregó el administrador. Después podrás iniciar sesión.",true,200);
    if (request.method !== "POST") return new NextResponse(null,{status:405,headers:{...noStore,Allow:"GET, HEAD, POST"}});
    if (request.headers.get("origin") !== request.nextUrl.origin || request.headers.get("sec-fetch-site") === "cross-site") return deny(request,"INVALID_ORIGIN");
    const size = Number(request.headers.get("content-length") ?? "0");
    if (!Number.isFinite(size) || size > 1024 || !request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return new NextResponse(null,{status:400,headers:noStore});
    // Limit the actual body too, including requests without a Content-Length.
    const reader = request.body?.getReader();
    if (!reader) return new NextResponse(null,{status:400,headers:noStore});
    let length = 0, body = "";
    const decoder = new TextDecoder();
    try {
      while (true) {
        const {done,value} = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > 1024) { await reader.cancel(); return new NextResponse(null,{status:413,headers:noStore}); }
        body += decoder.decode(value,{stream:true});
      }
      body += decoder.decode();
    } catch { return new NextResponse(null,{status:400,headers:noStore}); }
    const token = new URLSearchParams(body).get("key") ?? "";
    if (!deviceAllowed(token,process.env)) return page("Clave no válida","Verifica la clave con el administrador.",true,403);
    const response = NextResponse.redirect(new URL("/login",request.url),303);
    response.headers.set("Cache-Control","private, no-store");
    response.cookies.set(DEVICE_COOKIE,token,{httpOnly:true,secure:true,sameSite:"strict",path:"/",maxAge:60*60*24*90,priority:"high"});
    return response;
  }
  if (authorized) return null;
  if (!["GET","HEAD"].includes(request.method) || path.startsWith("/api/") || path === "/api") return deny(request,"DEVICE_DENIED");
  const response = NextResponse.redirect(new URL(DEVICE_PATH,request.url));
  response.headers.set("Cache-Control","private, no-store");
  return response;
}

