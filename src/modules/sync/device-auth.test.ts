import { beforeEach, describe, expect, it, vi } from "vitest";
import { bearerToken, createDeviceToken, hashDeviceToken } from "./crypto";
import { requireSyncDevice } from "./device-auth";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn(), updateCredential: vi.fn(), updateDevice: vi.fn(), transaction: vi.fn(), findUser: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: {
  user: { findUnique: mocks.findUser },
  syncDeviceCredential: { findUnique: mocks.findUnique, update: mocks.updateCredential },
  syncDevice: { update: mocks.updateDevice },
  $transaction: mocks.transaction,
} }));

const token = createDeviceToken();
const device = { id: "device-id", status: "AUTHORIZED", revokedAt: null, protocolVersion: 1, userId: "owner-id" };
const owner = { id: "owner-id", email: "ADMIN@EXAMPLE.TEST", active: true, deletedAt: null, roles: [{ role: { active: true, permissions: ["sync.view", "sync.devices.manage"].map(key => ({ permission: { key } })) } }] };
const credential = () => ({ id: "credential-id", deviceId: device.id, revokedAt: null, expiresAt: new Date(Date.now() + 60_000), device });
function request(header?: string) {
  return new Request("https://example.test/api/v1/sync/status", header === undefined ? {} : { headers: { authorization: header } });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findUnique.mockResolvedValue(credential());
  mocks.findUser.mockResolvedValue(owner);
  mocks.updateCredential.mockResolvedValue({});
  mocks.updateDevice.mockResolvedValue({});
  mocks.transaction.mockResolvedValue([]);
});

describe("Credenciales de sincronización de dispositivos", () => {
  it.each(["Device", "Bearer"])("acepta el esquema %s y valida la credencial contra su hash", async scheme => {
    expect(await requireSyncDevice(request(`${scheme} ${token}`))).toEqual({ ...device, ownerEmail: "admin@example.test" });
    expect(mocks.findUnique).toHaveBeenCalledWith({ where: { tokenHash: hashDeviceToken(token) }, include: { device: true } });
    expect(mocks.transaction).toHaveBeenCalledOnce();
  });

  it.each([undefined, "Device", "Bearer invalid", "Basic abc", `Basic ${token}`, `Bearer ${token} extra`, `Device ${token.slice(1)}`])("rechaza encabezados inválidos: %s", async header => {
    expect(bearerToken(request(header))).toBeNull();
    await expect(requireSyncDevice(request(header))).rejects.toMatchObject({ code: "DEVICE_UNAUTHORIZED", status: 401 });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it.each(["Device", "Bearer"])("rechaza un token %s no registrado", async scheme => {
    mocks.findUnique.mockResolvedValue(null);
    await expect(requireSyncDevice(request(`${scheme} ${token}`))).rejects.toMatchObject({ code: "DEVICE_UNAUTHORIZED", status: 401 });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rechaza credenciales Bearer expiradas", async () => {
    mocks.findUnique.mockResolvedValue({ ...credential(), expiresAt: new Date(Date.now() - 1000) });
    await expect(requireSyncDevice(request(`Bearer ${token}`))).rejects.toMatchObject({ code: "DEVICE_UNAUTHORIZED", status: 401 });
  });

  it("rechaza dispositivos revocados aunque presenten un token válido", async () => {
    mocks.findUnique.mockResolvedValue({ ...credential(), device: { ...device, status: "REVOKED", revokedAt: new Date() } });
    await expect(requireSyncDevice(request(`Bearer ${token}`))).rejects.toMatchObject({ code: "DEVICE_UNAUTHORIZED", status: 401 });
  });

  it("rechaza credenciales revocadas", async () => {
    mocks.findUnique.mockResolvedValue({ ...credential(), revokedAt: new Date() });
    await expect(requireSyncDevice(request(`Device ${token}`))).rejects.toMatchObject({ code: "DEVICE_UNAUTHORIZED", status: 401 });
  });

  it("exige la versión del protocolo correcta también para clientes antiguos", async () => {
    mocks.findUnique.mockResolvedValue({ ...credential(), device: { ...device, protocolVersion: 2 } });
    await expect(requireSyncDevice(request(`Bearer ${token}`))).rejects.toMatchObject({ code: "PROTOCOL_VERSION", status: 426 });
  });
  it("rechaza un dispositivo si el administrador fue desactivado", async () => {
    mocks.findUser.mockResolvedValue({ ...owner, active: false });
    await expect(requireSyncDevice(request(`Device ${token}`))).rejects.toMatchObject({ code: "USER_REVOKED", status: 403 });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rechaza si el administrador pierde los permisos de sincronización", async () => {
    mocks.findUser.mockResolvedValue({ ...owner, roles: [] });
    await expect(requireSyncDevice(request(`Device ${token}`))).rejects.toMatchObject({ code: "DEVICE_OWNER_FORBIDDEN", status: 403 });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

});
