import { NextResponse } from "next/server";
import { getApproval } from "../../../lib/procurement";
import { apiError } from "../../../lib/http";
import { ensureInitialised } from "../../../db/init";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureInitialised();
    return NextResponse.json(await getApproval());
  } catch (err) {
    return apiError(err);
  }
}
