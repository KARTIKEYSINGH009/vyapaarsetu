import test from "node:test";
import assert from "node:assert/strict";
import {
  computeAuditIntegrityHash,
  constantTimeEquals,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from "./crypto";
import { hasPermission } from "./rbac";
import { assertTransition, canTransition } from "./state-machine";
import { redactValue } from "./logger";
import { sanitizeNextPath, slugifyWorkspaceName } from "./request-security";

test("async scrypt hashes uniquely per salt and verifies accurately", async () => {
  const h1 = await hashPassword("StrongJars#2026");
  const h2 = await hashPassword("StrongJars#2026");
  assert.ok(h1.startsWith("scrypt:16384:8:1:"));
  assert.notEqual(h1, h2);
  assert.equal(await verifyPassword("StrongJars#2026", h1), true);
  assert.equal(await verifyPassword("StrongJars#2026", h2), true);
  assert.equal(await verifyPassword("WrongPassword#2026", h1), false);
  assert.equal(await verifyPassword("StrongJars#2026", "malformed"), false);
});

test("constantTimeEquals and sha256Hex compare safely", () => {
  const a = sha256Hex("token-alpha");
  const b = sha256Hex("token-alpha");
  const c = sha256Hex("token-beta");
  assert.equal(constantTimeEquals(a, b), true);
  assert.equal(constantTimeEquals(a, c), false);
  assert.equal(constantTimeEquals("short", "longer"), false);
});

test("RBAC matrix restricts approvals and member management strictly", () => {
  assert.equal(hasPermission("owner", "order:approve"), true);
  assert.equal(hasPermission("owner", "member:manage"), true);
  assert.equal(hasPermission("approver", "order:approve"), true);
  assert.equal(hasPermission("approver", "member:manage"), false);
  assert.equal(hasPermission("buyer", "rfq:write"), true);
  assert.equal(hasPermission("buyer", "order:approve"), false);
  assert.equal(hasPermission("viewer", "quote:read"), true);
  assert.equal(hasPermission("viewer", "rfq:write"), false);
});

test("procurement state machine supports clarification and rejects illegal jumps", () => {
  assert.equal(canTransition("rfq_sent", "needs_clarification"), true);
  assert.equal(canTransition("needs_clarification", "quoted"), true);
  assert.equal(canTransition("pending_approval", "approved"), true);
  assert.equal(canTransition("planned", "approved"), false);
  assert.equal(canTransition("rejected", "po_issued"), false);
  assert.throws(() => assertTransition("draft", "approved"));
});

test("logger redacts secrets, connection strings, and preview URLs", () => {
  const redacted = redactValue({
    email: "a@b.com",
    password: "secret",
    database_url: "postgresql://u:p@host/db",
    devPreviewUrl: "https://example.com/reset?token=xyz",
    nested: { apiKey: "sk-test", note: "safe" },
  }) as Record<string, unknown>;

  assert.equal(redacted.email, "a@b.com");
  assert.equal(redacted.password, "[redacted]");
  assert.equal(redacted.database_url, "[redacted]");
  assert.equal(redacted.devPreviewUrl, "[redacted]");
  assert.equal((redacted.nested as Record<string, unknown>).apiKey, "[redacted]");
  assert.equal((redacted.nested as Record<string, unknown>).note, "safe");
});

test("audit hash chain incorporates prevHash canonically", () => {
  const base = {
    id: "paud-1",
    workspaceId: "ws-1",
    actorUserId: "usr-1",
    actorType: "user",
    action: "auth.registered",
    entityType: "workspace",
    entityId: "ws-1",
    requestId: "req-1",
    createdAtIso: "2026-12-23T16:00:00.000Z",
  };
  const h1 = computeAuditIntegrityHash({ ...base, prevHash: "abc", payload: { a: 1, b: 2 } });
  const h2 = computeAuditIntegrityHash({ ...base, prevHash: "abc", payload: { b: 2, a: 1 } });
  const h3 = computeAuditIntegrityHash({ ...base, prevHash: "def", payload: { a: 1, b: 2 } });
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test("sanitizeNextPath blocks open redirects", () => {
  assert.equal(sanitizeNextPath("/settings/team"), "/settings/team");
  assert.equal(sanitizeNextPath("https://evil.example"), "/settings/team");
  assert.equal(sanitizeNextPath("//evil.example"), "/settings/team");
  assert.equal(sanitizeNextPath("/\\evil.example"), "/settings/team");
});

test("slugifyWorkspaceName produces clean URL slugs", () => {
  assert.equal(slugifyWorkspaceName("Kothri Pickle Co. Pvt. Ltd.!"), "kothri-pickle-co-pvt-ltd");
});

test("tenant isolation: foreign workspace id can never become active", async () => {
  const { selectActiveWorkspace } = await import("./auth");
  const mine = [
    { id: "ws-a", name: "A", slug: "a", city: null, role: "owner" as const, isDemoWorkspace: false },
    { id: "ws-b", name: "B", slug: "b", city: null, role: "viewer" as const, isDemoWorkspace: false },
  ];
  assert.equal(selectActiveWorkspace(mine, "ws-b", "ws-a").id, "ws-b");
  assert.equal(selectActiveWorkspace(mine, "ws-other-tenant", "ws-a").id, "ws-a");
  assert.equal(selectActiveWorkspace(mine, "ws-other-tenant", null).id, "ws-a");
  assert.equal(selectActiveWorkspace(mine, null, "ws-other-tenant").id, "ws-a");
});

test("verifyPassword rejects tampered scrypt parameters without hanging", async () => {
  const huge = `scrypt:1073741824:8:1:${"ab".repeat(16)}:${"cd".repeat(64)}`;
  assert.equal(await verifyPassword("whatever-password", huge), false);
  const badHex = `scrypt:16384:8:1:not-hex:${"cd".repeat(64)}`;
  assert.equal(await verifyPassword("whatever-password", badHex), false);
});

test("CSRF same-origin accepts the serving alias host and blocks cross-origin", async () => {
  process.env.SESSION_SECRET = "test-secret-at-least-32-characters-long";
  process.env.DATABASE_URL = process.env.DATABASE_URL ?? "postgres://unused";
  const { assertSameOrigin } = await import("./request-security");
  const ok = new Request("https://vyapaarsetu-ai.vercel.app/api/auth/login", {
    method: "POST",
    headers: { origin: "https://vyapaarsetu-ai.vercel.app", host: "vyapaarsetu-ai.vercel.app" },
  });
  assert.doesNotThrow(() => assertSameOrigin(ok));
  const evil = new Request("https://vyapaarsetu-ai.vercel.app/api/auth/login", {
    method: "POST",
    headers: { origin: "https://evil.example", host: "vyapaarsetu-ai.vercel.app" },
  });
  assert.throws(() => assertSameOrigin(evil));
});
