import { CapacitorHttp, type HttpOptions } from "@capacitor/core";
import { Network } from "@capacitor/network";
import { acknowledgeOperations, deviceStore, enqueueSale, getRows, installationId, pendingOperations, replaceRows, serverStore, sessionStore, syncStore } from "./store";
import type { MobileSession, StoredRow } from "../types";

const RESOURCES = ["settings", "catalogs", "products", "customers", "sales", "purchases", "expenses", "cash", "credits", "suppliers", "audit", "users"] as const;

function normalizeServer(value: string) {
  const url = new URL(value.trim());
  if (!/^https?:$/.test(url.protocol)) throw new Error("El servidor debe utilizar http o https.");
  return url.origin + url.pathname.replace(/\/$/, "");
}

async function nativeRequest(path: string, options: Omit<HttpOptions, "url"> = {}, auth: "session" | "device" | "none" = "session") {
  const server = normalizeServer(await serverStore.get());
  const session = await sessionStore.get();
  const device = await deviceStore.get();
  const authorization = auth === "session" && session ? `Session ${session.token}` : auth === "device" && device ? `Device ${device.token}` : undefined;
  const response = await CapacitorHttp.request({
    ...options,
    url: `${server}${path}`,
    headers: { "x-mdl-client": "capacitor", ...(authorization ? { authorization } : {}), ...(options.headers ?? {}) },
    connectTimeout: 12_000,
    readTimeout: 30_000,
  });
  return response;
}

function message(data: unknown, fallback: string) {
  return data && typeof data === "object" && "message" in data ? String(data.message) : fallback;
}

export async function login(server: string, email: string, password: string) {
  const normalized = normalizeServer(server);
  await serverStore.set(normalized);
  const response = await nativeRequest("/api/mobile/auth/login", { method: "POST", headers: { "content-type": "application/json" }, data: { email, password } }, "none");
  if (response.status < 200 || response.status >= 300) throw new Error(message(response.data, "No se pudo iniciar sesión."));
  const session = response.data.data as MobileSession;
  await sessionStore.set(session);
  return session;
}

export async function logout() {
  try { await nativeRequest("/api/mobile/auth/logout", { method: "POST" }); } catch { /* The local sign-out still completes offline. */ }
  await sessionStore.set(null);
}

export async function bootstrap() {
  for (const resource of RESOURCES) {
    const rows: StoredRow[] = [];
    for (let page = 0; ; page += 1) {
      const response = await nativeRequest(`/api/mobile/data/${resource}?page=${page}`, { method: "GET" });
      if (response.status !== 200) throw new Error(message(response.data, `No se pudo descargar ${resource}.`));
      const data = response.data.data as { items: StoredRow[]; hasMore: boolean };
      rows.push(...data.items);
      if (!data.hasMore) break;
    }
    await replaceRows(resource, rows);
  }
  const state = await syncStore.get();
  await syncStore.set({ ...state, lastSyncAt: new Date().toISOString(), error: undefined, pending: (await pendingOperations()).length });
  window.dispatchEvent(new Event("mdl:data"));
}

export async function pairDevice(pairingCode: string) {
  const session = await sessionStore.get();
  if (!session) throw new Error("Debes iniciar sesión.");
  const id = await installationId();
  const response = await nativeRequest("/api/v1/sync/devices/link", {
    method: "POST",
    headers: { "content-type": "application/json" },
    data: { pairingCode, ownerEmail: session.user.email, installationId: id, name: "Minimarket Don Lucho Android", platform: "ANDROID", deviceType: "PHONE", appVersion: "1.0.0", protocolVersion: 1 },
  }, "none");
  if (response.status < 200 || response.status >= 300) throw new Error(message(response.data, "No se pudo vincular el dispositivo."));
  const data = response.data.data as { token: string; deviceId: string; ownerEmail: string };
  await deviceStore.set({ ...data, installationId: id });
  return data;
}

export async function syncNow() {
  const device = await deviceStore.get();
  if (!device) throw new Error("Vincula este teléfono desde Seguridad antes de sincronizar operaciones offline.");
  const operations = await pendingOperations();
  for (let offset = 0; offset < operations.length; offset += 50) {
    const batch = operations.slice(offset, offset + 50);
    const response = await nativeRequest("/api/v1/sync/push", { method: "POST", headers: { "content-type": "application/json" }, data: { protocolVersion: 1, operations: batch } }, "device");
    if (response.status < 200 || response.status >= 300) throw new Error(message(response.data, "No se pudieron enviar las operaciones offline."));
    const results = response.data.data.results as { operationId: string; status: string; message?: string }[];
    const conflicts = results.filter(result => result.status !== "ACKNOWLEDGED");
    if (conflicts.length) throw new Error(conflicts[0].message || "La sincronización encontró un conflicto que requiere revisión.");
    await acknowledgeOperations(results.map(result => result.operationId));
  }
  let state = await syncStore.get();
  for (;;) {
    const response = await nativeRequest(`/api/v1/sync/pull?cursor=${encodeURIComponent(state.cursor)}&limit=200`, { method: "GET" }, "device");
    if (response.status !== 200) throw new Error(message(response.data, "No se pudieron recibir los cambios del servidor."));
    const data = response.data.data as { nextCursor: string; hasMore: boolean };
    state = { ...state, cursor: data.nextCursor };
    if (!data.hasMore) break;
  }
  await nativeRequest("/api/v1/sync/ack", { method: "POST", headers: { "content-type": "application/json" }, data: { cursor: state.cursor } }, "device");
  await syncStore.set(state);
  await bootstrap();
}

async function offlineResponse(path: string, init?: RequestInit) {
  const url = new URL(path, "https://mobile.local");
  if (url.pathname === "/api/products/search" && (!init?.method || init.method === "GET")) {
    const products = await getRows("products");
    const id = url.searchParams.get("id");
    const q = (url.searchParams.get("q") ?? "").trim().toLocaleLowerCase("es-PE");
    const rows = products.filter(product => id ? product.id === id : !q || [product.name, product.sku, ...(Array.isArray(product.barcodes) ? product.barcodes.map(item => (item as { code?: string }).code) : [])].some(value => String(value ?? "").toLocaleLowerCase("es-PE").includes(q))).slice(0, 30).map(product => ({ ...product, price: product.salePrice, unit: (product.unitOfMeasure as { symbol?: string } | undefined)?.symbol ?? "und" }));
    return new Response(JSON.stringify({ success: true, data: rows }), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (url.pathname === "/api/customers/search") {
    const body = typeof init?.body === "string" ? JSON.parse(init.body) as { q?: string } : {};
    const q = String(body.q ?? "").toLocaleLowerCase("es-PE");
    const rows = (await getRows("customers")).filter(customer => [customer.legalName, customer.firstName, customer.lastName, customer.dni].some(value => String(value ?? "").toLocaleLowerCase("es-PE").includes(q))).slice(0, 30).map(customer => ({ id: customer.id, name: customer.legalName || `${customer.firstName ?? ""} ${customer.lastName ?? ""}`.trim(), document: customer.dni, general: customer.general }));
    return new Response(JSON.stringify({ success: true, data: rows }), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (url.pathname === "/api/sales" && init?.method === "POST" && typeof init.body === "string") {
    const operation = await enqueueSale(JSON.parse(init.body) as Record<string, unknown>);
    const state = await syncStore.get();
    await syncStore.set({ ...state, pending: (await pendingOperations()).length });
    return new Response(JSON.stringify({ success: true, data: { id: operation.operationId, code: "PENDIENTE", offline: true } }), { status: 202, headers: { "content-type": "application/json" } });
  }
  throw new Error("Esta operación requiere conexión con el servidor.");
}

export function installFetchAdapter() {
  const browserFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (!path.startsWith("/api/")) return browserFetch(input, init);
    const status = await Network.getStatus();
    if (!status.connected) return offlineResponse(path, init);
    try {
      const headers = Object.fromEntries(new Headers(init?.headers).entries());
      let data: unknown;
      if (typeof init?.body === "string") {
        try { data = JSON.parse(init.body); } catch { data = init.body; }
      }
      const response = await nativeRequest(path, { method: init?.method ?? "GET", headers, data }, path.startsWith("/api/v1/sync/") ? "device" : "session");
      if (response.status >= 500) throw new Error(message(response.data, "Error del servidor."));
      return new Response(typeof response.data === "string" ? response.data : JSON.stringify(response.data), { status: response.status, headers: { "content-type": "application/json" } });
    } catch (error) {
      if (error instanceof Error && /requiere conexión|conflicto|credencial|permiso/i.test(error.message)) throw error;
      return offlineResponse(path, init);
    }
  };
}
