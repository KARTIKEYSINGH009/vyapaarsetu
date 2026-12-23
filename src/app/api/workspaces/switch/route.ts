import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../../db/init";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, sessions } from "@/db";
import { writeAuditEvent } from "@/lib/audit";
import {
  requireWorkspaceContext,
  SESSION_TTL_SECONDS,
  WORKSPACE_COOKIE_NAME,
} from "@/lib/auth";
import { isProduction } from "@/lib/env";
import { AppError, errorResponse } from "@/lib/errors";
import {
  assertSameOrigin,
  getClientIpHash,
  getRequestId,
  safeReadJson,
} from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SwitchSchema = z.object({
  workspaceId: z.string().trim().min(1).max(80),
});

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    assertSameOrigin(request);
    const ctx = await requireWorkspaceContext(request);
    const raw = await safeReadJson(request, 4 * 1024);
    const parsed = SwitchSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid workspaceId.");
    }

    const target = ctx.workspaces.find((w) => w.id === parsed.data.workspaceId);
    if (!target) {
      throw new AppError(403, "FORBIDDEN", "You are not a member of that workspace.");
    }

    const db = getDb();
    await db
      .update(sessions)
      .set({ activeWorkspaceId: target.id })
      .where(eq(sessions.id, ctx.sessionId));

    await writeAuditEvent({
      workspaceId: target.id,
      actorUserId: ctx.user.id,
      actorType: "user",
      actorLabel: ctx.user.email,
      action: "workspace.switched",
      severity: "info",
      entityType: "workspace",
      entityId: target.id,
      requestId,
      ipHash: getClientIpHash(request),
      payload: { fromWorkspaceId: ctx.activeWorkspace.id },
    });

    const response = NextResponse.json(
      { activeWorkspace: target, requestId },
      { status: 200, headers: { "x-request-id": requestId } }
    );
    response.cookies.set(WORKSPACE_COOKIE_NAME, target.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction(),
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return response;
  } catch (err) {
    return errorResponse(err, requestId);
  }
}
