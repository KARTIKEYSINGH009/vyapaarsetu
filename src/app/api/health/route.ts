import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../db/init";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { getRequestId } from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  const startedAt = Date.now();
  try {
    await ensureInitialised();
    const db = getDb();
    await db.execute(sql`select 1 as ok`);
    return NextResponse.json(
      {
        status: "ok",
        service: "vyapaarsetu",
        db: "connected",
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
        requestId,
      },
      { status: 200, headers: { "x-request-id": requestId, "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      {
        status: "degraded",
        service: "vyapaarsetu",
        db: "unreachable",
        timestamp: new Date().toISOString(),
        requestId,
      },
      { status: 503, headers: { "x-request-id": requestId, "Cache-Control": "no-store" } }
    );
  }
}
