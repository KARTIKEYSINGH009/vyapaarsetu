import crypto from "node:crypto";
import { desc, eq, isNull } from "drizzle-orm";
import { getDb, platformAuditLogs } from "@/db";
import { computeAuditIntegrityHash } from "./crypto";
import { redactValue } from "./logger";

export interface WriteAuditInput {
  workspaceId: string | null;
  actorUserId: string | null;
  actorType: "user" | "agent" | "system" | "webhook";
  actorLabel: string;
  action: string;
  severity?: "info" | "warning" | "blocked" | "approved" | "security";
  entityType: string;
  entityId: string;
  requestId: string;
  ipHash?: string | null;
  prevHash?: string | null;
  payload: Record<string, unknown>;
}

export function buildAuditInsertRow(input: WriteAuditInput) {
  const id = `paud-${crypto.randomUUID()}`;
  const createdAt = new Date();
  const prevHash = input.prevHash ?? null;
  const safePayload = redactValue(input.payload) as Record<string, unknown>;
  const integrityHash = computeAuditIntegrityHash({
    id,
    workspaceId: input.workspaceId,
    actorUserId: input.actorUserId,
    actorType: input.actorType,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    requestId: input.requestId,
    payload: safePayload,
    prevHash,
    createdAtIso: createdAt.toISOString(),
  });

  return {
    id,
    workspaceId: input.workspaceId,
    actorUserId: input.actorUserId,
    actorType: input.actorType,
    actorLabel: input.actorLabel,
    action: input.action,
    severity: input.severity ?? "info",
    entityType: input.entityType,
    entityId: input.entityId,
    requestId: input.requestId,
    ipHash: input.ipHash ?? null,
    payload: safePayload,
    prevHash,
    integrityHash,
    createdAt,
  };
}

/**
 * Links each entry to the latest workspace audit hash.
 * Note: Under concurrent HTTP requests on neon-http without advisory locks,
 * two simultaneous rows can share a parent hash; immutability is strictly enforced
 * by the Postgres BEFORE UPDATE/DELETE trigger.
 */
export async function writeAuditEvent(input: WriteAuditInput): Promise<string> {
  const db = getDb();
  const prevRows = await db
    .select({ integrityHash: platformAuditLogs.integrityHash })
    .from(platformAuditLogs)
    .where(
      input.workspaceId
        ? eq(platformAuditLogs.workspaceId, input.workspaceId)
        : isNull(platformAuditLogs.workspaceId)
    )
    .orderBy(desc(platformAuditLogs.createdAt), desc(platformAuditLogs.id))
    .limit(1);

  const row = buildAuditInsertRow({
    ...input,
    prevHash: prevRows[0]?.integrityHash ?? null,
  });
  await db.insert(platformAuditLogs).values(row);
  return row.id;
}
