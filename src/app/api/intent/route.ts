import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createIntent } from "../../../lib/procurement";
import { apiError } from "../../../lib/http";
import { ensureInitialised } from "../../../db/init";

export const dynamic = "force-dynamic";

const Body = z.object({
  transcript: z.string().min(1).max(500),
  quantity: z.number().int().positive().max(100000),
  ceilingPaise: z.number().int().positive().max(1000000),
  deadlineLabel: z.string().min(1).max(40),
});

export async function POST(req: NextRequest) {
  try {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid_body", message: parsed.error.message, simulated: true },
        { status: 400 },
      );
    }
    await ensureInitialised();
    const intent = await createIntent(parsed.data);
    return NextResponse.json({ simulated: true, intent }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
