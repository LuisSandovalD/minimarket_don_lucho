import { NextResponse } from "next/server";
import { apiError, checkOrigin } from "@/lib/http";
import { setCollectionSchedule } from "@/modules/credits/service";
export async function PUT(request: Request) {
  try {
    checkOrigin(request);
    return NextResponse.json({ success: true, data: await setCollectionSchedule(await request.json()) });
  } catch (error) { return apiError(error); }
}
