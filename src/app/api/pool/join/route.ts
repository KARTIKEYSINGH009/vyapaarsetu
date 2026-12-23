import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { joinPool } from "../../../../lib/procurement";
import { apiError } from "../../../../lib/http";
import { ensureInitialised } from "../../../../db/init";

export const dynamic = "force-dynamic";

const Body = z.object({ quantity: z.number().int().positive().max(100000) });

export async function POST(req: NextRequest) {
  try {
    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    const quantity = parsed.success ? parsed.data.quantity : 1000;
    await ensureInitialised();
    return NextResponse.json(await joinPool(quantity));
  } catch (err) {
    return apiError(err);
  }
}
