import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import argon2 from "argon2";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { clientIpFromHeaders } from "@/lib/rate-limit";
import { DEVICE_COOKIE, privateAccessAllowed, desktopMode } from "@/lib/private-access";

export async function assertPrivateAccess() {
  if (!privateAccessAllowed(await headers(), (await cookies()).get(DEVICE_COOKIE)?.value)) throw new AppError("PRIVATE_ACCESS", "Acceso restringido.", 403);
}

const COOKIE = "mdl_session";
const DAYS = 7;
const MAX_ACTIVE_SESSIONS = 5;

export const MOBILE_SESSION_SCHEME = "Session";

export function mobileSessionToken(headers: Pick<Headers, "get">) {
  const [scheme, token, ...rest] = (headers.get("authorization") ?? "").trim().split(/\s+/);
  return scheme === MOBILE_SESSION_SCHEME && /^[A-Za-z0-9_-]{43}$/.test(token ?? "") && rest.length === 0 ? token : null;
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const createToken = () => randomBytes(32).toString("base64url");
export const hashPassword = (password: string) => argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifyPassword = (hash: string, password: string) => argon2.verify(hash, password);

async function issueSession(userId: string, headerStore: Pick<Headers, "get">) {
  const token = createToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + DAYS * 86400000);
  await db.$transaction(async tx => {
    await tx.session.deleteMany({ where: { userId, expiresAt: { lte: now } } });
    const existing = await tx.session.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, select: { id: true }, skip: MAX_ACTIVE_SESSIONS - 1 });
    if (existing.length) await tx.session.deleteMany({ where: { id: { in: existing.map(s => s.id) } } });
    await tx.session.create({ data: { userId, tokenHash: hashToken(token), expiresAt, ip: clientIpFromHeaders(headerStore), userAgent: headerStore.get("user-agent")?.slice(0, 500) } });
  });
  return { token, expiresAt };
}

export async function createMobileSession(userId: string, requestHeaders: Pick<Headers, "get">) {
  return issueSession(userId, requestHeaders);
}

export async function createSession(userId: string) {
  await assertPrivateAccess();
  const { token, expiresAt } = await issueSession(userId, await headers());
  const cookieStore = await cookies();
  cookieStore.set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production" && !desktopMode(), sameSite: "lax", path: "/", expires: expiresAt, priority: "high" });
}

export async function destroySession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  cookieStore.delete(COOKIE);
}

export async function getSessionUser() {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const mobileToken = mobileSessionToken(headerStore);
  if (!mobileToken && !privateAccessAllowed(headerStore, cookieStore.get(DEVICE_COOKIE)?.value)) return null;
  const token = mobileToken ?? cookieStore.get(COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: { include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } } } } });
  if (!session || session.expiresAt <= new Date() || !session.user.active || session.user.deletedAt) return null;
  const activeRoles = session.user.roles.filter(({ role }) => role.active);
  const permissions = [...new Set(activeRoles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.key)))];
  return { sessionId: session.id, id: session.user.id, name: session.user.name, email: session.user.email, imageUrl: session.user.imageUrl, roles: activeRoles.map(({ role }) => role.name), permissions };
}

export async function revokeMobileSession(token: string) {
  await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export async function requireUser() { const user = await getSessionUser(); if (!user) throw new AppError("UNAUTHORIZED", "Debes iniciar sesión.", 401); return user; }
export async function requirePermission(permission: string) {
  const user = await requireUser();
  if (!user.permissions.includes(permission)) throw new AppError("FORBIDDEN", "No tienes permiso para realizar esta acción.", 403);
  return user;
}

