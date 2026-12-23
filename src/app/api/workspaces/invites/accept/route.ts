import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../../../db/init";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, sessions, workspaceInvites, workspaceMembers } from "@/db";
import { writeAuditEvent } from "@/lib/audit";
import {
  requireWorkspaceContext,
  SESSION_TTL_SECONDS,
  WORKSPACE_COOKIE_NAME,
} from "@/lib/auth";
import { sha256Hex } from "@/lib/crypto";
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

const AcceptSchema = z.object({
  token: z.string().trim().min(16).max(200),
});

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    assertSameOrigin(request);
    const ctx = await requireWorkspaceContext(request, {
      requireVerifiedEmail: true,
    });

    const raw = await safeReadJson(request, 4 * 1024);
    const parsed = AcceptSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid invite token.");
    }

    const db = getDb();
    const tokenHash = sha256Hex(parsed.data.token);
    const now = new Date();

    const consumed = await db
      .update(workspaceInvites)
      .set({ acceptedAt: now })
      .where(
        and(
          eq(workspaceInvites.tokenHash, tokenHash),
          eq(workspaceInvites.email, ctx.user.email.toLowerCase()),
          isNull(workspaceInvites.acceptedAt),
          isNull(workspaceInvites.revokedAt),
          gt(workspaceInvites.expiresAt, now)
        )
      )
      .returning({
        id: workspaceInvites.id,
        workspaceId: workspaceInvites.workspaceId,
        role: workspaceInvites.role,
      });

    const invite = consumed[0];
    if (!invite) {
      throw new AppError(
        404,
        "NOT_FOUND",
        "Invite link is invalid, expired, revoked, or belongs to a different email address."
      );
    }

    await db.batch([
      db
        .insert(workspaceMembers)
        .values({
          id: `wm-${crypto.randomUUID()}`,
          workspaceId: invite.workspaceId,
          userId: ctx.user.id,
          role: invite.role,
        })
        .onConflictDoNothing(),
      db
        .update(sessions)
        .set({ activeWorkspaceId: invite.workspaceId })
        .where(eq(sessions.id, ctx.sessionId)),
    ]);

    await writeAuditEvent({
      workspaceId: invite.workspaceId,
      actorUserId: ctx.user.id,
      actorType: "user",
      actorLabel: ctx.user.email,
      action: "workspace.invite_accepted",
      severity: "info",
      entityType: "workspace_invite",
      entityId: invite.id,
      requestId,
      ipHash: getClientIpHash(request),
      payload: { role: invite.role },
    });

    const response = NextResponse.json(
      { ok: true, workspaceId: invite.workspaceId, role: invite.role, requestId },
      { status: 200, headers: { "x-request-id": requestId } }
    );
    response.cookies.set(WORKSPACE_COOKIE_NAME, invite.workspaceId, {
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
