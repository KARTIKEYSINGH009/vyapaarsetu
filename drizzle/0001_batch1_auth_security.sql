CREATE TABLE IF NOT EXISTS "users" (
  "id" text PRIMARY KEY NOT NULL,
  "email" text NOT NULL,
  "password_hash" text NOT NULL,
  "full_name" text NOT NULL,
  "phone" text,
  "preferred_locale" text NOT NULL DEFAULT 'en' CHECK ("preferred_locale" IN ('en')),
  "is_platform_admin" boolean NOT NULL DEFAULT false,
  "email_verified_at" timestamptz,
  "disabled_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_uidx" ON "users" ("email");

CREATE TABLE IF NOT EXISTS "workspaces" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "slug" text NOT NULL,
  "business_type" text NOT NULL DEFAULT 'micro_brand',
  "gstin" text,
  "city" text,
  "pincode" text,
  "default_ceiling_paise" integer NOT NULL DEFAULT 1500 CHECK ("default_ceiling_paise" > 0),
  "monthly_ai_budget_paise" integer NOT NULL DEFAULT 50000 CHECK ("monthly_ai_budget_paise" >= 0),
  "is_demo_workspace" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "workspaces_slug_uidx" ON "workspaces" ("slug");

CREATE TABLE IF NOT EXISTS "workspace_members" (
  "id" text PRIMARY KEY NOT NULL,
  "workspace_id" text NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "role" text NOT NULL DEFAULT 'buyer' CHECK ("role" IN ('owner', 'approver', 'buyer', 'viewer')),
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "workspace_members_ws_user_uidx" ON "workspace_members" ("workspace_id", "user_id");
CREATE INDEX IF NOT EXISTS "workspace_members_user_idx" ON "workspace_members" ("user_id");

CREATE TABLE IF NOT EXISTS "workspace_invites" (
  "id" text PRIMARY KEY NOT NULL,
  "workspace_id" text NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "email" text NOT NULL,
  "role" text NOT NULL DEFAULT 'buyer' CHECK ("role" IN ('approver', 'buyer', 'viewer')),
  "token_hash" text NOT NULL,
  "invited_by_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "expires_at" timestamptz NOT NULL,
  "accepted_at" timestamptz,
  "revoked_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "workspace_invites_token_hash_uidx" ON "workspace_invites" ("token_hash");
CREATE INDEX IF NOT EXISTS "workspace_invites_ws_email_idx" ON "workspace_invites" ("workspace_id", "email");

CREATE TABLE IF NOT EXISTS "sessions" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "active_workspace_id" text REFERENCES "workspaces"("id") ON DELETE set null,
  "token_hash" text NOT NULL,
  "ip_hash" text NOT NULL,
  "user_agent" text NOT NULL DEFAULT '',
  "expires_at" timestamptz NOT NULL,
  "revoked_at" timestamptz,
  "last_seen_at" timestamptz NOT NULL DEFAULT now(),
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "sessions_token_hash_uidx" ON "sessions" ("token_hash");
CREATE INDEX IF NOT EXISTS "sessions_user_idx" ON "sessions" ("user_id");
CREATE INDEX IF NOT EXISTS "sessions_expires_idx" ON "sessions" ("expires_at");

CREATE TABLE IF NOT EXISTS "email_verification_tokens" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "email" text NOT NULL,
  "token_hash" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "email_verify_token_hash_uidx" ON "email_verification_tokens" ("token_hash");
CREATE INDEX IF NOT EXISTS "email_verify_user_idx" ON "email_verification_tokens" ("user_id");

CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "token_hash" text NOT NULL,
  "ip_hash" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "password_reset_token_hash_uidx" ON "password_reset_tokens" ("token_hash");
CREATE INDEX IF NOT EXISTS "password_reset_user_idx" ON "password_reset_tokens" ("user_id");

CREATE TABLE IF NOT EXISTS "consent_records" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "workspace_id" text REFERENCES "workspaces"("id") ON DELETE set null,
  "purpose" text NOT NULL,
  "version" text NOT NULL,
  "granted" boolean NOT NULL,
  "locale" text NOT NULL DEFAULT 'en',
  "ip_hash" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "consent_records_user_purpose_idx" ON "consent_records" ("user_id", "purpose");

CREATE TABLE IF NOT EXISTS "rate_limits" (
  "bucket_key" text NOT NULL,
  "window_start" timestamptz NOT NULL,
  "count" integer NOT NULL DEFAULT 1,
  "expires_at" timestamptz NOT NULL,
  PRIMARY KEY ("bucket_key", "window_start")
);
CREATE INDEX IF NOT EXISTS "rate_limits_expires_idx" ON "rate_limits" ("expires_at");

CREATE TABLE IF NOT EXISTS "platform_audit_logs" (
  "id" text PRIMARY KEY NOT NULL,
  "workspace_id" text,
  "actor_user_id" text,
  "actor_type" text NOT NULL,
  "actor_label" text NOT NULL,
  "action" text NOT NULL,
  "severity" text NOT NULL DEFAULT 'info',
  "entity_type" text NOT NULL,
  "entity_id" text NOT NULL,
  "request_id" text NOT NULL,
  "ip_hash" text,
  "payload" jsonb NOT NULL,
  "prev_hash" text,
  "integrity_hash" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "platform_audit_ws_created_idx" ON "platform_audit_logs" ("workspace_id", "created_at");
CREATE INDEX IF NOT EXISTS "platform_audit_action_idx" ON "platform_audit_logs" ("action");

-- Enforce database-level append-only immutability on audit records
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'platform_audit_logs is strictly append-only (% blocked)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_platform_audit_logs_immutable
BEFORE UPDATE OR DELETE ON "platform_audit_logs"
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
