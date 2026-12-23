import { NextResponse } from "next/server";
import { reject } from "../../../lib/procurement";
import { apiError } from "../../../lib/http";
import { ensureInitialised } from "../../../db/init";

export const dynamic = "force-dynamic";

/** Reject: zero order rows are created. */
export async function POST() {
  try {
    await ensureInitialised();
    return NextResponse.json(await reject());
  } catch (err) {
    return apiError(err);
  }
}
