import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../../db/init";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, users, workspaceMembers, workspaces } from "@/db";
import { writeAuditEvent } from "@/lib/audit";
import { createSession, setSessionCookies } from "@/lib/auth";
import { runDummyPasswordCheck, sha256Hex, verifyPassword } from "@/lib/crypto";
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

const LoginSchema = z.object({
  email: z.string().trim().email().max(160).transform((e) => e.toLowerCase()),
  password: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    assertSameOrigin(request);
    const ipHash = getClientIpHash(request);

    await enforceRateLimit({
      bucketKey: `auth:login:ip:${ipHash}`,
      limit: 20,
      windowSeconds: 900,
    });

    const raw = await safeReadJson(request, 8 * 1024);
    const parsed = LoginSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Enter a valid email and password.");
    }

    const { email, password } = parsed.data;
    await enforceRateLimit({
      bucketKey: `auth:login:acct:${sha256Hex(email).slice(0, 24)}`,
      limit: 10,
      windowSeconds: 900,
    });

    const db = getDb();
    const userRows = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    const user = userRows[0];
    if (!user) {
      await runDummyPasswordCheck(password);
      throw new AppError(401, "UNAUTHORIZED", "Invalid email or password.");
    }

    const passwordValid = !user.disabledAt && (await verifyPassword(password, user.passwordHash));
    if (!passwordValid) {
      await writeAuditEvent({
        workspaceId: null,
        actorUserId: user.id,
        actorType: "user",
        actorLabel: user.email,
        action: "auth.login_failed",
        severity: "security",
        entityType: "user",
        entityId: user.id,
        requestId,
        ipHash,
        payload: { disabled: Boolean(user.disabledAt) },
      });
      throw new AppError(401, "UNAUTHORIZED", "Invalid email or password.");
    }

    const memberRows = await db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        slug: workspaces.slug,
        city: workspaces.city,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
      .where(eq(workspaceMembers.userId, user.id))
      .orderBy(asc(workspaceMembers.createdAt), asc(workspaces.id));

    const primaryWorkspace = memberRows[0];
    if (!primaryWorkspace) {
      throw new AppError(403, "FORBIDDEN", "No workspace is attached to this account.");
    }

    const { rawToken, sessionId } = await createSession({
      userId: user.id,
      activeWorkspaceId: primaryWorkspace.id,
      request,
    });

    await writeAuditEvent({
      workspaceId: primaryWorkspace.id,
      actorUserId: user.id,
      actorType: "user",
      actorLabel: user.email,
      action: "auth.login_succeeded",
      severity: "info",
      entityType: "session",
      entityId: sessionId,
      requestId,
      ipHash,
      payload: { workspaceCount: memberRows.length },
    });

    const response = NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          preferredLocale: user.preferredLocale,
          emailVerified: Boolean(user.emailVerifiedAt),
          isPlatformAdmin: user.isPlatformAdmin,
        },
        activeWorkspace: primaryWorkspace,
        workspaces: memberRows,
        requestId,
      },
      { status: 200, headers: { "x-request-id": requestId } }
    );

    setSessionCookies(response, rawToken, primaryWorkspace.id);
    return response;
  } catch (err) {
    return errorResponse(err, requestId);
  }
}
