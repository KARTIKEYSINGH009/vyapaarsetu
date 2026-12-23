import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../../db/init";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { emailVerificationTokens, getDb, users } from "@/db";
import { writeAuditEvent } from "@/lib/audit";
import { sha256Hex } from "@/lib/crypto";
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

const VerifySchema = z.object({
  token: z.string().trim().min(16).max(200),
});

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    assertSameOrigin(request);
    const ipHash = getClientIpHash(request);

    await enforceRateLimit({
      bucketKey: `auth:verify:ip:${ipHash}`,
      limit: 20,
      windowSeconds: 900,
    });

    const raw = await safeReadJson(request, 4 * 1024);
    const parsed = VerifySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid verification token.");
    }

    const db = getDb();
    const now = new Date();
    const tokenHash = sha256Hex(parsed.data.token);

    const consumed = await db
      .update(emailVerificationTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(emailVerificationTokens.tokenHash, tokenHash),
          isNull(emailVerificationTokens.usedAt),
          gt(emailVerificationTokens.expiresAt, now)
        )
      )
      .returning({
        id: emailVerificationTokens.id,
        userId: emailVerificationTokens.userId,
        email: emailVerificationTokens.email,
      });

    const record = consumed[0];
    if (!record) {
      throw new AppError(400, "BAD_REQUEST", "Verification link is invalid or expired.");
    }

    await db
      .update(users)
      .set({ emailVerifiedAt: now, updatedAt: now })
      .where(and(eq(users.id, record.userId), eq(users.email, record.email)));

    await writeAuditEvent({
      workspaceId: null,
      actorUserId: record.userId,
      actorType: "user",
      actorLabel: record.email,
      action: "auth.email_verified",
      severity: "info",
      entityType: "user",
      entityId: record.userId,
      requestId,
      ipHash,
      payload: {},
    });

    return NextResponse.json(
      { ok: true, emailVerified: true, requestId },
      { status: 200, headers: { "x-request-id": requestId } }
    );
  } catch (err) {
    return errorResponse(err, requestId);
  }
}
