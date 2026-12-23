import crypto from "node:crypto";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, sessions, users, workspaceMembers, workspaces } from "@/db";
import { generateOpaqueToken, sha256Hex } from "./crypto";
import { getServerEnv, isProduction } from "./env";
import { AppError } from "./errors";
import {
  assertPermission,
  isWorkspaceRole,
  listPermissions,
  type Permission,
  type WorkspaceRole,
} from "./rbac";
import { getClientIpHash } from "./request-security";

export const SESSION_COOKIE_NAME = "vs_session";
export const WORKSPACE_COOKIE_NAME = "vs_ws";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;

export interface AuthUserDTO {
  id: string;
  email: string;
  fullName: string;
  preferredLocale: string;
  emailVerified: boolean;
  isPlatformAdmin: boolean;
}

export interface WorkspaceSummaryDTO {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  role: WorkspaceRole;
  isDemoWorkspace: boolean;
}

export interface SessionContext {
  sessionId: string;
  user: AuthUserDTO;
  workspaces: WorkspaceSummaryDTO[];
  activeWorkspace: WorkspaceSummaryDTO;
  permissions: Permission[];
}

export function extractCookieValue(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function setSessionCookies(
  response: NextResponse,
  rawToken: string,
  activeWorkspaceId: string
): void {
  const secure = isProduction();
  response.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  response.cookies.set(WORKSPACE_COOKIE_NAME, activeWorkspaceId, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookies(response: NextResponse): void {
  const secure = isProduction();
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(WORKSPACE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
}

export function buildNewSessionRow(params: {
  userId: string;
  activeWorkspaceId: string;
  request: Request;
}) {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const id = `ses-${crypto.randomUUID()}`;
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  const userAgent = (params.request.headers.get("user-agent") || "").slice(0, 260);

  return {
    rawToken,
    row: {
      id,
      userId: params.userId,
      activeWorkspaceId: params.activeWorkspaceId,
      tokenHash,
      ipHash: getClientIpHash(params.request),
      userAgent,
      expiresAt,
      lastSeenAt: new Date(),
    },
  };
}

export async function createSession(params: {
  userId: string;
  activeWorkspaceId: string;
  request: Request;
}): Promise<{ sessionId: string; rawToken: string }> {
  const db = getDb();
  const { rawToken, row } = buildNewSessionRow(params);
  await db.insert(sessions).values(row);
  return { sessionId: row.id, rawToken };
}


/**
 * Tenant isolation core: the active workspace can only ever be one the
 * user is a member of. A preferred/header/cookie workspace id belonging
 * to another tenant is ignored here and rejected explicitly in
 * requireWorkspaceContext when sent via x-workspace-id.
 */
export function selectActiveWorkspace(
  workspaces: WorkspaceSummaryDTO[],
  preferredWorkspaceId: string | null | undefined,
  sessionWorkspaceId: string | null | undefined
): WorkspaceSummaryDTO {
  return (
    workspaces.find((w) => w.id === preferredWorkspaceId) ??
    workspaces.find((w) => w.id === sessionWorkspaceId) ??
    workspaces[0]
  );
}

export async function getSessionFromRequest(
  request: Request
): Promise<SessionContext | null> {
  getServerEnv(); // fail clearly (503) when SESSION_SECRET is missing/short
  const rawToken = extractCookieValue(request, SESSION_COOKIE_NAME);
  if (!rawToken || rawToken.length < 20) return null;

  const preferredWorkspaceId =
    request.headers.get("x-workspace-id") ??
    extractCookieValue(request, WORKSPACE_COOKIE_NAME);

  const db = getDb();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      sessionId: sessions.id,
      activeWorkspaceId: sessions.activeWorkspaceId,
      lastSeenAt: sessions.lastSeenAt,
      userId: users.id,
      email: users.email,
      fullName: users.fullName,
      preferredLocale: users.preferredLocale,
      emailVerifiedAt: users.emailVerifiedAt,
      isPlatformAdmin: users.isPlatformAdmin,
      disabledAt: users.disabledAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now)
      )
    )
    .limit(1);

  const s = rows[0];
  if (!s || s.disabledAt) return null;

  const memberRows = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      slug: workspaces.slug,
      city: workspaces.city,
      role: workspaceMembers.role,
      isDemoWorkspace: workspaces.isDemoWorkspace,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, s.userId))
    .orderBy(asc(workspaceMembers.createdAt), asc(workspaces.id));

  const wsList: WorkspaceSummaryDTO[] = memberRows
    .filter((r) => isWorkspaceRole(r.role))
    .map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      city: r.city,
      role: r.role as WorkspaceRole,
      isDemoWorkspace: r.isDemoWorkspace,
    }));

  if (wsList.length === 0) return null;

  const activeWorkspace = selectActiveWorkspace(
    wsList,
    preferredWorkspaceId,
    s.activeWorkspaceId
  );

  if (now.getTime() - s.lastSeenAt.getTime() > 15 * 60 * 1000) {
    db.update(sessions)
      .set({ lastSeenAt: now })
      .where(eq(sessions.id, s.sessionId))
      .catch(() => {});
  }

  return {
    sessionId: s.sessionId,
    user: {
      id: s.userId,
      email: s.email,
      fullName: s.fullName,
      preferredLocale: s.preferredLocale,
      emailVerified: Boolean(s.emailVerifiedAt),
      isPlatformAdmin: s.isPlatformAdmin,
    },
    workspaces: wsList,
    activeWorkspace,
    permissions: listPermissions(activeWorkspace.role),
  };
}

export async function requireWorkspaceContext(
  request: Request,
  opts?: { permission?: Permission; requireVerifiedEmail?: boolean }
): Promise<SessionContext> {
  const ctx = await getSessionFromRequest(request);
  if (!ctx) {
    throw new AppError(401, "UNAUTHORIZED", "Please sign in to continue.");
  }

  const explicitWs = request.headers.get("x-workspace-id");
  if (explicitWs && !ctx.workspaces.some((w) => w.id === explicitWs)) {
    throw new AppError(403, "FORBIDDEN", "Access to this workspace is denied.");
  }

  if (opts?.requireVerifiedEmail && !ctx.user.emailVerified) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Verify your email address before performing this action."
    );
  }

  if (opts?.permission) {
    assertPermission(ctx.activeWorkspace.role, opts.permission);
  }

  return ctx;
}

export async function revokeSessionByToken(rawToken: string | null): Promise<void> {
  if (!rawToken) return;
  const db = getDb();
  const tokenHash = sha256Hex(rawToken);
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)));
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  const db = getDb();
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}
