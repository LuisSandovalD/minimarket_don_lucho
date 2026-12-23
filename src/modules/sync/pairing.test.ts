import { beforeEach, describe, expect, it, vi } from "vitest";
import { linkDevice } from "./service";
import { linkDeviceSchema } from "./schemas";

const tx = vi.hoisted(() => ({
  syncPairingCode: { findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  syncDevice: { findUnique: vi.fn(), upsert: vi.fn() },
  syncDeviceCredential: { updateMany: vi.fn(), create: vi.fn() },
  syncCursor: { upsert: vi.fn() },
  user: { findUnique: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ db: { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) } }));
vi.mock("@/modules/sales/service", () => ({ createSaleAs: vi.fn() }));

const input = {
  pairingCode: "00123456", ownerEmail: "admin@example.test", installationId: "c7c68dbd-b5ac-4331-9a87-e1aa2c6a34d7",
  name: "Minimarket Don Lucho", platform: "WINDOWS" as const, deviceType: "DESKTOP" as const, appVersion: "1.0.8", protocolVersion: 1 as const,
};
const owner = { id: "owner-id", email: "admin@example.test", active: true, deletedAt: null, roles: [{ role: { active: true, permissions: ["sync.view", "sync.devices.manage"].map(key => ({ permission: { key } })) } }] };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_SECRET", "test-only-secret-long-enough-for-pairing");
  tx.syncPairingCode.findUnique.mockResolvedValue({ id: "code-id", createdById: owner.id, expiresAt: new Date(Date.now()+60_000), usedAt: null });
  tx.user.findUnique.mockResolvedValue(owner);
  tx.syncDevice.findUnique.mockResolvedValue(null);
  tx.syncPairingCode.updateMany.mockResolvedValue({ count: 1 });
  tx.syncDevice.upsert.mockResolvedValue({ id: "device-id" });
});

describe("Vinculación al administrador inicial", () => {
  it("exige el correo del propietario en nuevas vinculaciones", () => {
    expect(linkDeviceSchema.safeParse({ ...input, ownerEmail: undefined }).success).toBe(false);
  });
  it("valida la identidad antes de gastar el código", async () => {
    await expect(linkDevice({ ...input, ownerEmail: "other@example.test" })).rejects.toMatchObject({ code: "OWNER_MISMATCH", status: 403 });
    expect(tx.syncPairingCode.updateMany).not.toHaveBeenCalled();
    expect(tx.syncDevice.upsert).not.toHaveBeenCalled();
  });
  it("no cambia de propietario una instalación existente", async () => {
    tx.syncDevice.findUnique.mockResolvedValue({ userId: "other-id" });
    await expect(linkDevice(input)).rejects.toMatchObject({ code: "DEVICE_OWNER_MISMATCH" });
    expect(tx.syncPairingCode.updateMany).not.toHaveBeenCalled();
  });
  it("no permite usar un código generado por una cuenta deshabilitada", async () => {
    tx.user.findUnique.mockResolvedValue({ ...owner, active: false });
    await expect(linkDevice(input)).rejects.toMatchObject({ code: "USER_REVOKED" });
    expect(tx.syncPairingCode.updateMany).not.toHaveBeenCalled();
  });
  it("autoriza y emite credencial al propietario confirmado", async () => {
    const result = await linkDevice(input);
    expect(result).toMatchObject({ deviceId: "device-id", ownerEmail: owner.email });
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tx.syncDevice.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ userId: owner.id, status: "AUTHORIZED" }) }));
    expect(tx.syncDeviceCredential.updateMany).toHaveBeenCalledOnce();
    expect(tx.syncDeviceCredential.create).toHaveBeenCalledWith({ data: expect.objectContaining({ expiresAt: result.expiresAt }) });
  });
});
