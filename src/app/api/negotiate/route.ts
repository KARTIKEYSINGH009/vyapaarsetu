import { NextResponse } from "next/server";
import { runNegotiation, getLatestNegotiation } from "../../../lib/negotiation";
import { apiError } from "../../../lib/http";
import { ensureInitialised } from "../../../db/init";

export const dynamic = "force-dynamic";
// LLM negotiation can take a while across 3 suppliers x up to 4 rounds.
export const maxDuration = 120;

/** Latest persisted negotiation transcript (empty state before first run). */
export async function GET() {
  try {
    await ensureInitialised();
    return NextResponse.json(await getLatestNegotiation());
  } catch (err) {
    return apiError(err);
  }
}

/**
 * Run a negotiation for the demo intent. Live LLM when GEMINI_API_KEY /
 * OPENAI_API_KEY is set; otherwise the honestly labelled scripted fallback.
 */
export async function POST() {
  try {
    await ensureInitialised();
    return NextResponse.json(await runNegotiation());
  } catch (err) {
    return apiError(err);
  }
}
