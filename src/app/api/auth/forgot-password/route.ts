import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../../db/init";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, passwordResetTokens, users } from "@/db";
import { writeAuditEvent } from "@/lib/audit";
import { generateOpaqueToken, sha256Hex } from "@/lib/crypto";
import { getServerEnv } from "@/lib/env";
import { AppError, errorResponse } from "@/lib/errors";
import { sendPasswordResetEmail } from "@/lib/mailer";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  assertSameOrigin,
  getClientIpHash,
  getRequestId,
  safeReadJson,
} from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ForgotSchema = z.object({
  email: z.string().trim().email().max(160).transform((e) => e.toLowerCase()),
});

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    assertSameOrigin(request);
    const ipHash = getClientIpHash(request);

    await enforceRateLimit({
      bucketKey: `auth:forgot:ip:${ipHash}`,
      limit: 10,
      windowSeconds: 900,
    });

    const raw = await safeReadJson(request, 4 * 1024);
    const parsed = ForgotSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Enter a valid email address.");
    }

    const { email } = parsed.data;
    await enforceRateLimit({
      bucketKey: `auth:forgot:acct:${sha256Hex(email).slice(0, 24)}`,
      limit: 4,
      windowSeconds: 900,
    });

    const db = getDb();
    const userRows = await db
      .select({ id: users.id, email: users.email, disabledAt: users.disabledAt })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    const user = userRows[0];
    let devPreviewUrl: string | undefined;

    if (user && !user.disabledAt) {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await db.insert(passwordResetTokens).values({
        id: `prt-${crypto.randomUUID()}`,
        userId: user.id,
        tokenHash,
        ipHash,
        expiresAt,
      });

      const resetUrl = `${getServerEnv().resolvedAppUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
      const mail = await sendPasswordResetEmail({ to: user.email, resetUrl, requestId });
      devPreviewUrl = mail.devPreviewUrl;

      await writeAuditEvent({
        workspaceId: null,
        actorUserId: user.id,
        actorType: "user",
        actorLabel: user.email,
        action: "auth.password_reset_requested",
        severity: "security",
        entityType: "user",
        entityId: user.id,
        requestId,
        ipHash,
        payload: { providerConfigured: mail.providerConfigured },
      });
    }

    return NextResponse.json(
      {
        ok: true,
        message: "If an account exists for that email, a reset link will be sent.",
        ...(devPreviewUrl ? { devPreviewUrl } : {}),
        requestId,
      },
      { status: 200, headers: { "x-request-id": requestId } }
    );
  } catch (err) {
    return errorResponse(err, requestId);
  }
}
