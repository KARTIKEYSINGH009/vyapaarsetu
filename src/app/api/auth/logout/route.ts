import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../../db/init";
import { writeAuditEvent } from "@/lib/audit";
import {
  clearSessionCookies,
  extractCookieValue,
  getSessionFromRequest,
  revokeSessionByToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { errorResponse } from "@/lib/errors";
import { assertSameOrigin, getClientIpHash, getRequestId } from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    assertSameOrigin(request);
    const ctx = await getSessionFromRequest(request);
    await revokeSessionByToken(extractCookieValue(request, SESSION_COOKIE_NAME));

    if (ctx) {
      await writeAuditEvent({
        workspaceId: ctx.activeWorkspace.id,
        actorUserId: ctx.user.id,
        actorType: "user",
        actorLabel: ctx.user.email,
        action: "auth.logout",
        severity: "info",
        entityType: "session",
        entityId: ctx.sessionId,
        requestId,
        ipHash: getClientIpHash(request),
        payload: {},
      });
    }

    const response = NextResponse.json(
      { ok: true, requestId },
      { status: 200, headers: { "x-request-id": requestId } }
    );
    clearSessionCookies(response);
    return response;
  } catch (err) {
    return errorResponse(err, requestId);
  }
}
