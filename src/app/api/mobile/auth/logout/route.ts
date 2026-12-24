import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { mobileSessionToken, revokeMobileSession } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const token = mobileSessionToken(request.headers);
    if (token) await revokeMobileSession(token);
    return NextResponse.json({ success: true, data: null }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
