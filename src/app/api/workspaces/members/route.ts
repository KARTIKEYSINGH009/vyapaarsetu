import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureInitialised } from "../../../../db/init";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, users, workspaceInvites, workspaceMembers, workspaces } from "@/db";
import { writeAuditEvent } from "@/lib/audit";
import { requireWorkspaceContext } from "@/lib/auth";
import { generateOpaqueToken, sha256Hex } from "@/lib/crypto";
import { getServerEnv } from "@/lib/env";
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

const InviteSchema = z.object({
  email: z.string().trim().email().max(160).transform((e) => e.toLowerCase()),
  role: z.enum(["approver", "buyer", "viewer"]).default("buyer"),
});

const RevokeInviteSchema = z.object({
  inviteId: z.string().trim().min(1).max(80),
});

const RemoveSchema = z.object({
  memberId: z.string().trim().min(1).max(80),
});

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    const ctx = await requireWorkspaceContext(request, { permission: "member:read" });
    const db = getDb();

    const members = await db
      .select({
        memberId: workspaceMembers.id,
        userId: users.id,
        email: users.email,
        fullName: users.fullName,
        role: workspaceMembers.role,
        joinedAt: workspaceMembers.createdAt,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(workspaceMembers.workspaceId, ctx.activeWorkspace.id));

    const pendingInvites = await db
      .select({
        id: workspaceInvites.id,
        email: workspaceInvites.email,
        role: workspaceInvites.role,
        expiresAt: workspaceInvites.expiresAt,
        createdAt: workspaceInvites.createdAt,
      })
      .from(workspaceInvites)
      .where(
        and(
          eq(workspaceInvites.workspaceId, ctx.activeWorkspace.id),
          isNull(workspaceInvites.acceptedAt),
          isNull(workspaceInvites.revokedAt),
          gt(workspaceInvites.expiresAt, new Date())
        )
      );

    return NextResponse.json(
      { workspace: ctx.activeWorkspace, members, pendingInvites, requestId },
      { status: 200, headers: { "x-request-id": requestId, "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return errorResponse(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    assertSameOrigin(request);
    const ctx = await requireWorkspaceContext(request, { permission: "member:manage" });

    await enforceRateLimit({
      bucketKey: `ws:invite:${ctx.activeWorkspace.id}`,
      limit: 20,
      windowSeconds: 3600,
    });

    const raw = await safeReadJson(request, 8 * 1024);
    const parsed = InviteSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Enter a valid email and role.");
    }

    const db = getDb();
    const { email, role } = parsed.data;

    const existingMember = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(
        and(
          eq(workspaceMembers.workspaceId, ctx.activeWorkspace.id),
          eq(users.email, email)
        )
      )
      .limit(1);
    if (existingMember.length > 0) {
      throw new AppError(409, "CONFLICT", "That person is already a member of this workspace.");
    }
    const rawInviteToken = generateOpaqueToken(24);
    const tokenHash = sha256Hex(rawInviteToken);
    const inviteId = `inv-${crypto.randomUUID()}`;
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

    await db.insert(workspaceInvites).values({
      id: inviteId,
      workspaceId: ctx.activeWorkspace.id,
      email,
      role,
      tokenHash,
      invitedByUserId: ctx.user.id,
      expiresAt,
    });

    await writeAuditEvent({
      workspaceId: ctx.activeWorkspace.id,
      actorUserId: ctx.user.id,
      actorType: "user",
      actorLabel: ctx.user.email,
      action: "workspace.member_invited",
      severity: "info",
      entityType: "workspace_invite",
      entityId: inviteId,
      requestId,
      ipHash: getClientIpHash(request),
      payload: { invitedEmail: email, role, expiresAt: expiresAt.toISOString() },
    });

    const inviteUrl = `${getServerEnv().resolvedAppUrl}/settings/team?invite=${encodeURIComponent(rawInviteToken)}`;
    return NextResponse.json(
      {
        invite: { id: inviteId, email, role, expiresAt: expiresAt.toISOString() },
        inviteUrl,
        deliveryNote:
          "Email delivery connects in Batch 3. Share this single-use link directly with the invited user (requires a verified email to accept).",
        requestId,
      },
      { status: 201, headers: { "x-request-id": requestId } }
    );
  } catch (err) {
    return errorResponse(err, requestId);
  }
}

export async function PATCH(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    assertSameOrigin(request);
    const ctx = await requireWorkspaceContext(request, { permission: "member:manage" });
    const raw = await safeReadJson(request, 4 * 1024);
    const parsed = RevokeInviteSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "inviteId is required.");
    }

    const db = getDb();
    const updated = await db
      .update(workspaceInvites)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(workspaceInvites.id, parsed.data.inviteId),
          eq(workspaceInvites.workspaceId, ctx.activeWorkspace.id),
          isNull(workspaceInvites.acceptedAt),
          isNull(workspaceInvites.revokedAt)
        )
      )
      .returning({ id: workspaceInvites.id, email: workspaceInvites.email });

    if (updated.length === 0) {
      throw new AppError(404, "NOT_FOUND", "Active invite not found.");
    }

    await writeAuditEvent({
      workspaceId: ctx.activeWorkspace.id,
      actorUserId: ctx.user.id,
      actorType: "user",
      actorLabel: ctx.user.email,
      action: "workspace.invite_revoked",
      severity: "warning",
      entityType: "workspace_invite",
      entityId: updated[0].id,
      requestId,
      ipHash: getClientIpHash(request),
      payload: { email: updated[0].email },
    });

    return NextResponse.json(
      { ok: true, requestId },
      { status: 200, headers: { "x-request-id": requestId } }
    );
  } catch (err) {
    return errorResponse(err, requestId);
  }
}

export async function DELETE(request: Request) {
  const requestId = getRequestId(request);
  try {
    await ensureInitialised();
    assertSameOrigin(request);
    const ctx = await requireWorkspaceContext(request, { permission: "member:manage" });
    const raw = await safeReadJson(request, 4 * 1024);
    const parsed = RemoveSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "memberId is required.");
    }

    const db = getDb();

    const [, deletedRows] = await db.batch([
      db
        .update(workspaces)
        .set({ updatedAt: sql`${workspaces.updatedAt}` })
        .where(eq(workspaces.id, ctx.activeWorkspace.id)),
      db
        .delete(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.id, parsed.data.memberId),
            eq(workspaceMembers.workspaceId, ctx.activeWorkspace.id),
            sql`(${workspaceMembers.role} <> 'owner' OR (SELECT count(*) FROM workspace_members wm2 WHERE wm2.workspace_id = ${ctx.activeWorkspace.id} AND wm2.role = 'owner') > 1)`
          )
        )
        .returning({
          id: workspaceMembers.id,
          userId: workspaceMembers.userId,
          role: workspaceMembers.role,
        }),
    ]);

    const removed = deletedRows[0];
    if (!removed) {
      const exists = await db
        .select({ role: workspaceMembers.role })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.id, parsed.data.memberId),
            eq(workspaceMembers.workspaceId, ctx.activeWorkspace.id)
          )
        )
        .limit(1);

      if (exists[0]?.role === "owner") {
        throw new AppError(409, "CONFLICT", "Cannot remove the last owner of a workspace.");
      }
      throw new AppError(404, "NOT_FOUND", "Member not found in this workspace.");
    }

    await writeAuditEvent({
      workspaceId: ctx.activeWorkspace.id,
      actorUserId: ctx.user.id,
      actorType: "user",
      actorLabel: ctx.user.email,
      action: "workspace.member_removed",
      severity: "warning",
      entityType: "workspace_member",
      entityId: removed.id,
      requestId,
      ipHash: getClientIpHash(request),
      payload: { removedUserId: removed.userId, removedRole: removed.role },
    });

    return NextResponse.json(
      { ok: true, requestId },
      { status: 200, headers: { "x-request-id": requestId } }
    );
  } catch (err) {
    return errorResponse(err, requestId);
  }
}
