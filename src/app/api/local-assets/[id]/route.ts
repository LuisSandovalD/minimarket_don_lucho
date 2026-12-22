import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { z } from "zod";
import { desktopMode } from "@/lib/private-access";
export const runtime = "nodejs";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!desktopMode()) return new Response(null, { status: 404 });
  try {
    await requireUser();
    const id = z.uuid().parse((await params).id);
    const image = await db.localAsset.findUnique({ where: { id } });
    if (!image) return new Response(null,{status:404});
    return new Response(new Uint8Array(image.data), { headers: { "Content-Type": image.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch(error) { return apiError(error); }
}
