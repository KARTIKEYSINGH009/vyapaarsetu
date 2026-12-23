import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../../db/init";
import { getSessionFromRequest } from "@/lib/auth";
import { errorResponse } from "@/lib/errors";
import { getRequestId } from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    const ctx = await getSessionFromRequest(request);
    if (!ctx) {
      return NextResponse.json(
        { authenticated: false, requestId },
        { status: 401, headers: { "x-request-id": requestId, "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      {
        authenticated: true,
        user: ctx.user,
        activeWorkspace: ctx.activeWorkspace,
        workspaces: ctx.workspaces,
        permissions: ctx.permissions,
        requestId,
      },
      { status: 200, headers: { "x-request-id": requestId, "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return errorResponse(err, requestId);
  }
}
