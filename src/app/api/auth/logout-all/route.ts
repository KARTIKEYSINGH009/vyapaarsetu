import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../../db/init";
import { writeAuditEvent } from "@/lib/audit";
import {
  clearSessionCookies,
  requireWorkspaceContext,
  revokeAllUserSessions,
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
    const ctx = await requireWorkspaceContext(request);
    await revokeAllUserSessions(ctx.user.id);

    await writeAuditEvent({
      workspaceId: ctx.activeWorkspace.id,
      actorUserId: ctx.user.id,
      actorType: "user",
      actorLabel: ctx.user.email,
      action: "auth.logout_all",
      severity: "security",
      entityType: "user",
      entityId: ctx.user.id,
      requestId,
      ipHash: getClientIpHash(request),
      payload: {},
    });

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
