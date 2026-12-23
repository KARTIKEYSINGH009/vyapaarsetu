import { NextResponse } from "next/server";
import { getAudit } from "../../../lib/procurement";
import { apiError } from "../../../lib/http";
import { ensureInitialised } from "../../../db/init";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureInitialised();
    return NextResponse.json(await getAudit());
  } catch (err) {
    return apiError(err);
  }
}
