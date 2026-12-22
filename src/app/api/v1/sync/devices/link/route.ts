import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { rateLimit, clientIpFromHeaders } from "@/lib/rate-limit";
import { linkDeviceSchema } from "@/modules/sync/schemas";
import { linkDevice } from "@/modules/sync/service";

export async function POST(request: Request) {
  try {
    await rateLimit("sync-pairing", clientIpFromHeaders(request.headers), 10, 600);
    const result = await linkDevice(linkDeviceSchema.parse(await request.json()));
    return NextResponse.json({ success: true, data: result }, { status: 201, headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
