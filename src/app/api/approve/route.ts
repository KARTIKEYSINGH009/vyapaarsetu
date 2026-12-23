import { NextResponse } from "next/server";
import { approve } from "../../../lib/procurement";
import { apiError } from "../../../lib/http";
import { ensureInitialised } from "../../../db/init";

export const dynamic = "force-dynamic";

/** Approval gate: the only route that creates an order row. */
export async function POST() {
  try {
    await ensureInitialised();
    return NextResponse.json(await approve());
  } catch (err) {
    return apiError(err);
  }
}
