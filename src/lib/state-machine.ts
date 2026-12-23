import { AppError } from "./errors";

export const PROCUREMENT_STATUSES = [
  "draft",
  "planned",
  "rfq_sent",
  "needs_clarification",
  "quoted",
  "pool_pending",
  "pending_approval",
  "approved",
  "po_issued",
  "dispatched",
  "delivered",
  "closed",
  "rejected",
  "cancelled",
  "expired",
  "disputed",
] as const;

export type ProcurementStatus = (typeof PROCUREMENT_STATUSES)[number];

const ALLOWED_TRANSITIONS: Record<ProcurementStatus, ReadonlySet<ProcurementStatus>> = {
  draft: new Set(["planned", "cancelled"]),
  planned: new Set(["rfq_sent", "cancelled"]),
  rfq_sent: new Set(["needs_clarification", "quoted", "expired", "cancelled"]),
  needs_clarification: new Set(["quoted", "rfq_sent", "expired", "cancelled"]),
  quoted: new Set(["pool_pending", "pending_approval", "expired", "cancelled"]),
  pool_pending: new Set(["pending_approval", "quoted", "expired", "cancelled"]),
  pending_approval: new Set(["approved", "rejected", "expired", "cancelled"]),
  approved: new Set(["po_issued", "cancelled"]),
  po_issued: new Set(["dispatched", "disputed", "cancelled"]),
  dispatched: new Set(["delivered", "disputed"]),
  delivered: new Set(["closed", "disputed"]),
  closed: new Set([]),
  rejected: new Set([]),
  cancelled: new Set([]),
  expired: new Set(["planned"]),
  disputed: new Set(["closed", "cancelled", "po_issued"]),
};

export function canTransition(from: ProcurementStatus, to: ProcurementStatus): boolean {
  return ALLOWED_TRANSITIONS[from].has(to);
}

export function assertTransition(from: ProcurementStatus, to: ProcurementStatus): void {
  if (!canTransition(from, to)) {
    throw new AppError(
      409,
      "INVALID_TRANSITION",
      `Illegal procurement status transition: ${from} -> ${to}.`
    );
  }
}
