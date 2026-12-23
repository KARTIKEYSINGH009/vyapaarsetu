import { AppError } from "./errors";

export const WORKSPACE_ROLES = ["owner", "approver", "buyer", "viewer"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export type Permission =
  | "workspace:read"
  | "workspace:update"
  | "member:read"
  | "member:manage"
  | "sku:read"
  | "sku:write"
  | "rfq:read"
  | "rfq:write"
  | "quote:read"
  | "pool:join"
  | "order:approve"
  | "order:reject"
  | "audit:read"
  | "billing:manage";

const ROLE_PERMISSIONS: Record<WorkspaceRole, ReadonlySet<Permission>> = {
  owner: new Set<Permission>([
    "workspace:read",
    "workspace:update",
    "member:read",
    "member:manage",
    "sku:read",
    "sku:write",
    "rfq:read",
    "rfq:write",
    "quote:read",
    "pool:join",
    "order:approve",
    "order:reject",
    "audit:read",
    "billing:manage",
  ]),
  approver: new Set<Permission>([
    "workspace:read",
    "member:read",
    "sku:read",
    "rfq:read",
    "rfq:write",
    "quote:read",
    "pool:join",
    "order:approve",
    "order:reject",
    "audit:read",
  ]),
  buyer: new Set<Permission>([
    "workspace:read",
    "member:read",
    "sku:read",
    "sku:write",
    "rfq:read",
    "rfq:write",
    "quote:read",
    "pool:join",
  ]),
  viewer: new Set<Permission>([
    "workspace:read",
    "sku:read",
    "rfq:read",
    "quote:read",
  ]),
};

export function hasPermission(role: WorkspaceRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function listPermissions(role: WorkspaceRole): Permission[] {
  return Array.from(ROLE_PERMISSIONS[role]);
}

export function assertPermission(role: WorkspaceRole, permission: Permission): void {
  if (!hasPermission(role, permission)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      `Role '${role}' lacks permission '${permission}'.`
    );
  }
}

export function isWorkspaceRole(value: string): value is WorkspaceRole {
  return (WORKSPACE_ROLES as readonly string[]).includes(value);
}
