import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { createMobileSession, getSessionUser } from "@/lib/auth";
import { clientIpFromHeaders } from "@/lib/rate-limit";
import { loginSchema } from "@/modules/auth/schemas";
import { authenticateCredentials, invalidLogin } from "@/modules/auth/credentials";

export async function POST(request: Request) {
  try {
    const input = loginSchema.parse(await request.json());
    const account = await authenticateCredentials(input, clientIpFromHeaders(request.headers));
    if (!account) return NextResponse.json(invalidLogin, { status: 401, headers: { "cache-control": "no-store" } });
    const session = await createMobileSession(account.id, request.headers);
    const authenticatedRequest = new Request(request.url, { headers: { authorization: `Session ${session.token}` } });
    void authenticatedRequest;
    const roles = await import("@/lib/db").then(({ db }) => db.user.findUniqueOrThrow({
      where: { id: account.id },
      include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
    }));
    const activeRoles = roles.roles.filter(({ role }) => role.active);
    const user = {
      id: roles.id,
      name: roles.name,
      email: roles.email,
      imageUrl: roles.imageUrl,
      roles: activeRoles.map(({ role }) => role.name),
      permissions: [...new Set(activeRoles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.key)))],
    };
    return NextResponse.json({ success: true, data: { token: session.token, expiresAt: session.expiresAt, user } }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
