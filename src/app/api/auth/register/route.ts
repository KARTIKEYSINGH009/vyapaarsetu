import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../../db/init";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  consentRecords,
  emailVerificationTokens,
  getDb,
  platformAuditLogs,
  sessions,
  users,
  workspaceMembers,
  workspaces,
} from "@/db";
import { buildAuditInsertRow } from "@/lib/audit";
import { buildNewSessionRow, setSessionCookies } from "@/lib/auth";
import { generateOpaqueToken, hashPassword, sha256Hex } from "@/lib/crypto";
import { getServerEnv } from "@/lib/env";
import { AppError, errorResponse } from "@/lib/errors";
import { sendVerificationEmail } from "@/lib/mailer";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  assertSameOrigin,
  getClientIpHash,
  getRequestId,
  safeReadJson,
  slugifyWorkspaceName,
} from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COMMON_WEAK_PASSWORDS = new Set([
  "1234567890",
  "password123",
  "qwerty1234",
  "vyapaarsetu",
  "iloveyou12",
]);

const RegisterSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160).transform((e) => e.toLowerCase()),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters.")
    .max(128),
  businessName: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(60).optional(),
  termsAccepted: z.literal(true, {
    error: "You must accept the Terms and Privacy Policy.",
  }),
  consentVersion: z.string().trim().min(1).max(20).default("v1.0-2026"),
});

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    assertSameOrigin(request);
    const ipHash = getClientIpHash(request);

    await enforceRateLimit({
      bucketKey: `auth:register:ip:${ipHash}`,
      limit: 8,
      windowSeconds: 3600,
    });

    const raw = await safeReadJson(request, 16 * 1024);
    const parsed = RegisterSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid registration input.",
        { details: parsed.error.issues.map((i) => i.message) }
      );
    }

    const { fullName, email, password, businessName, city, consentVersion } =
      parsed.data;

    if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
      throw new AppError(400, "VALIDATION_ERROR", "Choose a stronger password.");
    }

    const db = getDb();
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing.length > 0) {
      throw new AppError(
        409,
        "CONFLICT",
        "An account with this email already exists. Please sign in."
      );
    }

    const env = getServerEnv();
    const userId = `usr-${crypto.randomUUID()}`;
    const workspaceId = `ws-${crypto.randomUUID()}`;
    const memberId = `wm-${crypto.randomUUID()}`;
    const slug = `${slugifyWorkspaceName(businessName)}-${crypto.randomBytes(3).toString("hex")}`;
    const passwordHash = await hashPassword(password);
    const isPlatformAdmin = env.adminEmailSet.has(email);

    const rawVerifyToken = generateOpaqueToken(32);
    const verifyTokenHash = sha256Hex(rawVerifyToken);
    const verifyExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const { rawToken, row: sessionRow } = buildNewSessionRow({
      userId,
      activeWorkspaceId: workspaceId,
      request,
    });

    const auditRow = buildAuditInsertRow({
      workspaceId,
      actorUserId: userId,
      actorType: "user",
      actorLabel: email,
      action: "auth.registered",
      severity: "info",
      entityType: "workspace",
      entityId: workspaceId,
      requestId,
      ipHash,
      prevHash: null,
      payload: { consentVersion, city: city ?? null, role: "owner" },
    });

    await db.batch([
      db.insert(users).values({
        id: userId,
        email,
        passwordHash,
        fullName,
        preferredLocale: "en",
        isPlatformAdmin,
      }),
      db.insert(workspaces).values({
        id: workspaceId,
        name: businessName,
        slug,
        city: city ?? null,
      }),
      db.insert(workspaceMembers).values({
        id: memberId,
        workspaceId,
        userId,
        role: "owner",
      }),
      db.insert(emailVerificationTokens).values({
        id: `evt-${crypto.randomUUID()}`,
        userId,
        email,
        tokenHash: verifyTokenHash,
        expiresAt: verifyExpiresAt,
      }),
      db.insert(consentRecords).values([
        {
          id: `cns-${crypto.randomUUID()}`,
          userId,
          workspaceId,
          purpose: "account_terms",
          version: consentVersion,
          granted: true,
          locale: "en",
          ipHash,
        },
        {
          id: `cns-${crypto.randomUUID()}`,
          userId,
          workspaceId,
          purpose: "dpdp_privacy",
          version: consentVersion,
          granted: true,
          locale: "en",
          ipHash,
        },
      ]),
      db.insert(sessions).values(sessionRow),
      db.insert(platformAuditLogs).values(auditRow),
    ]);

    const verifyUrl = `${env.resolvedAppUrl}/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
    const mailResult = await sendVerificationEmail({ to: email, verifyUrl, requestId });

    const response = NextResponse.json(
      {
        user: {
          id: userId,
          email,
          fullName,
          preferredLocale: "en",
          emailVerified: false,
          isPlatformAdmin,
        },
        activeWorkspace: {
          id: workspaceId,
          name: businessName,
          slug,
          city: city ?? null,
          role: "owner",
        },
        emailVerification: {
          required: true,
          sent: mailResult.sent,
          providerConfigured: mailResult.providerConfigured,
          ...(mailResult.devPreviewUrl ? { devPreviewUrl: mailResult.devPreviewUrl } : {}),
        },
        requestId,
      },
      { status: 201, headers: { "x-request-id": requestId } }
    );

    setSessionCookies(response, rawToken, workspaceId);
    return response;
  } catch (err) {
    return errorResponse(err, requestId);
  }
}
