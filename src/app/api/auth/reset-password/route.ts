import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../../db/init";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, passwordResetTokens, sessions, users } from "@/db";
import { writeAuditEvent } from "@/lib/audit";
import { clearSessionCookies } from "@/lib/auth";
import { hashPassword, sha256Hex } from "@/lib/crypto";
import { AppError, errorResponse } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  assertSameOrigin,
  getClientIpHash,
  getRequestId,
  safeReadJson,
} from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ResetSchema = z.object({
  token: z.string().trim().min(16).max(200),
  newPassword: z.string().min(10, "Password must be at least 10 characters.").max(128),
});

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    assertSameOrigin(request);
    const ipHash = getClientIpHash(request);

    await enforceRateLimit({
      bucketKey: `auth:reset:ip:${ipHash}`,
      limit: 12,
      windowSeconds: 900,
    });

    const raw = await safeReadJson(request, 8 * 1024);
    const parsed = ResetSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid reset input."
      );
    }

    const db = getDb();
    const now = new Date();
    const tokenHash = sha256Hex(parsed.data.token);

    const consumed = await db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now)
        )
      )
      .returning({ userId: passwordResetTokens.userId });

    const tokenRow = consumed[0];
    if (!tokenRow) {
      throw new AppError(400, "BAD_REQUEST", "Reset link is invalid or expired.");
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);

    await db.batch([
      db
        .update(users)
        .set({ passwordHash, updatedAt: now })
        .where(eq(users.id, tokenRow.userId)),
      db
        .update(sessions)
        .set({ revokedAt: now })
        .where(and(eq(sessions.userId, tokenRow.userId), isNull(sessions.revokedAt))),
    ]);

    await writeAuditEvent({
      workspaceId: null,
      actorUserId: tokenRow.userId,
      actorType: "user",
      actorLabel: tokenRow.userId,
      action: "auth.password_reset_completed",
      severity: "security",
      entityType: "user",
      entityId: tokenRow.userId,
      requestId,
      ipHash,
      payload: { sessionsRevoked: true },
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
