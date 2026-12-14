import { NextResponse } from "next/server";
import { checkOrigin, apiError } from "@/lib/http";
import { executeOperation, executePurchaseBatch } from "@/modules/operations/service";
export async function POST(request: Request) { try { checkOrigin(request); const input = await request.json(); return NextResponse.json({ success: true, data: input?.kind === "purchase-batch" ? await executePurchaseBatch(input) : await executeOperation(input) }); } catch (error) { return apiError(error); } }
