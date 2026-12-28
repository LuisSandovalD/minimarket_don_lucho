import { Capacitor } from "@capacitor/core";
import { CapacitorSQLite, SQLiteConnection } from "@capacitor-community/sqlite";
import { Preferences } from "@capacitor/preferences";
import type { MobileSession, StoredRow, SyncState } from "../types";

const DATABASE = "minimarket_don_lucho";
const SESSION_KEY = "mobile-session-v1";
const SERVER_KEY = "mobile-server-v1";
const DEVICE_KEY = "mobile-device-v1";
const SYNC_KEY = "mobile-sync-v1";
let ready: Promise<void> | undefined;
const sqlite = new SQLiteConnection(CapacitorSQLite);

function webRows(table: string): StoredRow[] {
  try { return JSON.parse(localStorage.getItem(`mdl:${table}`) ?? "[]") as StoredRow[]; }
  catch { return []; }
}

async function initializeNative() {
  await sqlite.checkConnectionsConsistency();
  const connection = await sqlite.isConnection(DATABASE, false);
  if (!connection.result) await sqlite.createConnection(DATABASE, false, "no-encryption", 1, false);
  const opened = await CapacitorSQLite.isDBOpen({ database: DATABASE, readonly: false });
  if (!opened.result) await CapacitorSQLite.open({ database: DATABASE, readonly: false });
  await CapacitorSQLite.execute({
    database: DATABASE,
    statements: `
      CREATE TABLE IF NOT EXISTS mobile_records (
        table_name TEXT NOT NULL,
        record_id TEXT NOT NULL,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (table_name, record_id)
      );
      CREATE INDEX IF NOT EXISTS mobile_records_table ON mobile_records(table_name);
      CREATE TABLE IF NOT EXISTS mobile_outbox (
        operation_id TEXT PRIMARY KEY NOT NULL,
        kind TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        error TEXT
      );
    `,
    transaction: true,
  });
}

export function initializeStore() {
  ready ??= Capacitor.isNativePlatform() ? initializeNative() : Promise.resolve();
  return ready;
}

export async function replaceRows(table: string, rows: StoredRow[]) {
  await initializeStore();
  if (!Capacitor.isNativePlatform()) {
    localStorage.setItem(`mdl:${table}`, JSON.stringify(rows));
    return;
  }
  await CapacitorSQLite.beginTransaction({ database: DATABASE });
  try {
    await CapacitorSQLite.run({ database: DATABASE, statement: "DELETE FROM mobile_records WHERE table_name = ?", values: [table] });
    for (let offset = 0; offset < rows.length; offset += 200) {
      await CapacitorSQLite.executeSet({
        database: DATABASE,
        set: rows.slice(offset, offset + 200).map(row => ({
          statement: "INSERT OR REPLACE INTO mobile_records(table_name, record_id, payload, updated_at) VALUES (?, ?, ?, ?)",
          values: [table, String(row.id), JSON.stringify(row), new Date().toISOString()],
        })),
        transaction: false,
      });
    }
    await CapacitorSQLite.commitTransaction({ database: DATABASE });
  } catch (error) {
    await CapacitorSQLite.rollbackTransaction({ database: DATABASE });
    throw error;
  }
}

export async function getRows<T extends StoredRow = StoredRow>(table: string): Promise<T[]> {
  await initializeStore();
  if (!Capacitor.isNativePlatform()) return webRows(table) as T[];
  const result = await CapacitorSQLite.query({ database: DATABASE, statement: "SELECT payload FROM mobile_records WHERE table_name = ? ORDER BY record_id", values: [table], readonly: true });
  return (result.values ?? []).map(row => JSON.parse(String(row.payload)) as T);
}

export async function enqueueSale(payload: Record<string, unknown>) {
  await initializeStore();
  const operationId = String(payload.idempotencyKey || crypto.randomUUID());
  const operation = { kind: "SALE_CREATE", operationId, entityId: operationId, createdAt: new Date().toISOString(), payload: { ...payload, idempotencyKey: operationId } };
  if (!Capacitor.isNativePlatform()) {
    const rows = webRows("__outbox");
    rows.push({ id: operationId, ...operation });
    localStorage.setItem("mdl:__outbox", JSON.stringify(rows));
    return operation;
  }
  await CapacitorSQLite.run({
    database: DATABASE,
    statement: "INSERT OR REPLACE INTO mobile_outbox(operation_id, kind, entity_id, payload, created_at, status) VALUES (?, ?, ?, ?, ?, 'PENDING')",
    values: [operationId, operation.kind, operation.entityId, JSON.stringify(operation), operation.createdAt],
  });
  return operation;
}

export async function pendingOperations() {
  await initializeStore();
  if (!Capacitor.isNativePlatform()) return webRows("__outbox").map(row => row as unknown as Record<string, unknown>);
  const result = await CapacitorSQLite.query({ database: DATABASE, statement: "SELECT payload FROM mobile_outbox WHERE status = 'PENDING' ORDER BY created_at", readonly: true });
  return (result.values ?? []).map(row => JSON.parse(String(row.payload)) as Record<string, unknown>);
}

export async function acknowledgeOperations(ids: string[]) {
  if (!ids.length) return;
  await initializeStore();
  if (!Capacitor.isNativePlatform()) {
    localStorage.setItem("mdl:__outbox", JSON.stringify(webRows("__outbox").filter(row => !ids.includes(row.id))));
    return;
  }
  await CapacitorSQLite.executeSet({
    database: DATABASE,
    set: ids.map(id => ({ statement: "DELETE FROM mobile_outbox WHERE operation_id = ?", values: [id] })),
    transaction: true,
  });
}

async function getPreference<T>(key: string): Promise<T | null> {
  const { value } = await Preferences.get({ key });
  if (!value) return null;
  try { return JSON.parse(value) as T; } catch { return null; }
}

async function setPreference(key: string, value: unknown) {
  if (value == null) await Preferences.remove({ key });
  else await Preferences.set({ key, value: JSON.stringify(value) });
}

export const sessionStore = {
  get: () => getPreference<MobileSession>(SESSION_KEY),
  set: (value: MobileSession | null) => setPreference(SESSION_KEY, value),
};

export const serverStore = {
  get: async () => (await getPreference<string>(SERVER_KEY)) ?? (import.meta.env.VITE_MDL_API_URL || "http://localhost:3000"),
  set: (value: string) => setPreference(SERVER_KEY, value),
};

export const deviceStore = {
  get: () => getPreference<{ token: string; deviceId: string; installationId: string; ownerEmail: string }>(DEVICE_KEY),
  set: (value: { token: string; deviceId: string; installationId: string; ownerEmail: string } | null) => setPreference(DEVICE_KEY, value),
};

export const syncStore = {
  get: async (): Promise<SyncState> => (await getPreference<SyncState>(SYNC_KEY)) ?? { cursor: "0", pending: 0 },
  set: (value: SyncState) => setPreference(SYNC_KEY, value),
};

export async function installationId() {
  const existing = await getPreference<string>("mobile-installation-id-v1");
  if (existing) return existing;
  const value = crypto.randomUUID();
  await setPreference("mobile-installation-id-v1", value);
  return value;
}
