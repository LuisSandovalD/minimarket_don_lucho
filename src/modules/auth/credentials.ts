import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { verifyPassword } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

export const invalidLogin = {
  success: false,
  code: "INVALID_CREDENTIALS",
  message: "Correo o contraseña incorrectos.",
} as const;

export async function authenticateCredentials(input: { email: string; password: string }, address: string) {
  await Promise.all([
    rateLimit("login-account", input.email, 10, 900),
    rateLimit("login-ip", address, 30, 900),
  ]);
  const user = await db.user.findUnique({ where: { email: input.email } });
  if (!user || !user.active || user.deletedAt) {
    await audit({ userId: user?.id, action: "LOGIN_FAILED", module: "auth", resource: "Session", metadata: { email: input.email, reason: "invalid-account" } });
    return null;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await audit({ userId: user.id, action: "LOGIN_BLOCKED", module: "auth", resource: "Session", metadata: { email: input.email } });
    return null;
  }
  if (!await verifyPassword(user.passwordHash, input.password)) {
    const attempts = user.failedLoginCount + 1;
    await db.user.update({
      where: { id: user.id },
      data: { failedLoginCount: attempts >= 5 ? 0 : attempts, lockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60000) : null },
    });
    await audit({ userId: user.id, action: "LOGIN_FAILED", module: "auth", resource: "Session", metadata: { email: input.email, attempt: Math.min(attempts, 5) } });
    return null;
  }
  await db.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });
  await audit({ userId: user.id, action: "LOGIN", module: "auth", resource: "Session", metadata: { client: "credentials" } });
  return user;
}
