import { sql } from "drizzle-orm";
import { getDb } from "./index";
import { seedDatabase } from "./seed";

/**
 * Safe auto-initialisation for production (Vercel + Neon).
 *
 * The DATABASE_URL secret lives only in Vercel env vars, so `db:push` /
 * `db:seed` cannot be run against production from a laptop. Instead, the
 * first API call on a fresh Neon database creates the schema and seeds the
 * simulated demo network, then every later call is a memoised no-op.
 *
 * Safety properties:
 * - CREATE TABLE / CREATE UNIQUE INDEX IF NOT EXISTS only: never drops,
 *   truncates or alters existing data. No destructive endpoint exists.
 * - DDL mirrors src/db/schema.ts exactly (same tables, columns, defaults,
 *   foreign keys and the unique indexes the seed upserts rely on), so a
 *   database prepared here and one prepared via `npm run db:push` match.
 * - Seed is the existing idempotent, simulated-labelled seed; re-running it
 *   upserts on slug / unique indexes and never duplicates guard/audit rows.
 * - Batch 1 auth tables (users/workspaces/sessions/audit/rate limits) are
 *   created the same idempotent way, including the append-only audit
 *   trigger, so no manual psql migration is needed in production.
 * - Auto-init never creates orders. The approval gate (POST /api/approve)
 *   remains the only path that creates an order row.
 * - No secrets in code: the connection string comes from DATABASE_URL only.
 */

const DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS suppliers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    region text NOT NULL,
    simulated boolean NOT NULL DEFAULT true,
    consent_status text NOT NULL DEFAULT 'simulated_opt_in',
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS founders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE,
    display_name text NOT NULL,
    region text NOT NULL,
    language text NOT NULL DEFAULT 'hi',
    simulated boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS intents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    founder_id uuid NOT NULL REFERENCES founders(id),
    item text NOT NULL,
    quantity integer NOT NULL,
    ceiling_paise integer NOT NULL,
    deadline_label text NOT NULL,
    transcript text NOT NULL,
    status text NOT NULL DEFAULT 'open',
    simulated boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS quotes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id uuid NOT NULL REFERENCES suppliers(id),
    item text NOT NULL,
    base_paise integer NOT NULL,
    freight_paise integer NOT NULL,
    gst_paise integer NOT NULL,
    landed_paise integer NOT NULL,
    claimed_landed_paise integer,
    freight_disclosed_upfront boolean NOT NULL DEFAULT true,
    min_quantity integer NOT NULL DEFAULT 1,
    pooled_only boolean NOT NULL DEFAULT false,
    delivery_label text NOT NULL,
    payment_terms text NOT NULL,
    trap_flag text,
    simulated boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS pool_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    founder_id uuid NOT NULL REFERENCES founders(id),
    intent_id uuid REFERENCES intents(id),
    item text NOT NULL,
    quantity integer NOT NULL,
    simulated boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    intent_id uuid NOT NULL REFERENCES intents(id),
    quote_id uuid NOT NULL REFERENCES quotes(id),
    founder_id uuid NOT NULL REFERENCES founders(id),
    quantity integer NOT NULL,
    landed_paise integer NOT NULL,
    total_paise integer NOT NULL,
    saving_paise integer NOT NULL,
    status text NOT NULL DEFAULT 'simulated_created',
    simulated boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS guard_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    type text NOT NULL,
    supplier_id uuid REFERENCES suppliers(id),
    detail text NOT NULL,
    blocked boolean NOT NULL DEFAULT true,
    simulated boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS browser_proofs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id uuid NOT NULL REFERENCES suppliers(id),
    page_label text NOT NULL,
    source_label text NOT NULL,
    extracted jsonb NOT NULL,
    read_only boolean NOT NULL DEFAULT true,
    simulated boolean NOT NULL DEFAULT true,
    captured_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS audit_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event text NOT NULL,
    actor text NOT NULL,
    detail text NOT NULL,
    metadata jsonb,
    simulated boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS negotiation_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id uuid NOT NULL DEFAULT gen_random_uuid(),
    intent_id uuid REFERENCES intents(id),
    supplier_slug text NOT NULL,
    round integer NOT NULL,
    speaker text NOT NULL,
    message text NOT NULL,
    offer_base_paise integer,
    offer_freight_paise integer,
    offer_gst_paise integer,
    offer_claimed_landed_paise integer,
    offer_min_quantity integer,
    landed_paise integer,
    guard_blocked boolean NOT NULL DEFAULT false,
    provider text NOT NULL,
    simulated boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS negotiation_messages_run_idx ON negotiation_messages (run_id)`,
  `CREATE INDEX IF NOT EXISTS negotiation_messages_created_idx ON negotiation_messages (created_at)`,
  // Unique indexes the seed/procurement upserts conflict-target. Slug uniques
  // are also declared inline above (matching schema.ts `.unique()`); these
  // named indexes guarantee the upsert targets exist even if a table was
  // created earlier by another path.
  `CREATE UNIQUE INDEX IF NOT EXISTS suppliers_slug_uq ON suppliers (slug)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS founders_slug_uq ON founders (slug)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS quotes_supplier_item_uq ON quotes (supplier_id, item)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS pool_members_founder_item_uq ON pool_members (founder_id, item)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS orders_intent_uq ON orders (intent_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS browser_proofs_supplier_page_uq ON browser_proofs (supplier_id, page_label)`,
];

const AUTH_DDL: string[] = [
  "CREATE TABLE IF NOT EXISTS \"users\" (\n  \"id\" text PRIMARY KEY NOT NULL,\n  \"email\" text NOT NULL,\n  \"password_hash\" text NOT NULL,\n  \"full_name\" text NOT NULL,\n  \"phone\" text,\n  \"preferred_locale\" text NOT NULL DEFAULT 'en' CHECK (\"preferred_locale\" IN ('en')),\n  \"is_platform_admin\" boolean NOT NULL DEFAULT false,\n  \"email_verified_at\" timestamptz,\n  \"disabled_at\" timestamptz,\n  \"created_at\" timestamptz NOT NULL DEFAULT now(),\n  \"updated_at\" timestamptz NOT NULL DEFAULT now()\n)",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"users_email_uidx\" ON \"users\" (\"email\")",
  "CREATE TABLE IF NOT EXISTS \"workspaces\" (\n  \"id\" text PRIMARY KEY NOT NULL,\n  \"name\" text NOT NULL,\n  \"slug\" text NOT NULL,\n  \"business_type\" text NOT NULL DEFAULT 'micro_brand',\n  \"gstin\" text,\n  \"city\" text,\n  \"pincode\" text,\n  \"default_ceiling_paise\" integer NOT NULL DEFAULT 1500 CHECK (\"default_ceiling_paise\" > 0),\n  \"monthly_ai_budget_paise\" integer NOT NULL DEFAULT 50000 CHECK (\"monthly_ai_budget_paise\" >= 0),\n  \"is_demo_workspace\" boolean NOT NULL DEFAULT false,\n  \"created_at\" timestamptz NOT NULL DEFAULT now(),\n  \"updated_at\" timestamptz NOT NULL DEFAULT now()\n)",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"workspaces_slug_uidx\" ON \"workspaces\" (\"slug\")",
  "CREATE TABLE IF NOT EXISTS \"workspace_members\" (\n  \"id\" text PRIMARY KEY NOT NULL,\n  \"workspace_id\" text NOT NULL REFERENCES \"workspaces\"(\"id\") ON DELETE cascade,\n  \"user_id\" text NOT NULL REFERENCES \"users\"(\"id\") ON DELETE cascade,\n  \"role\" text NOT NULL DEFAULT 'buyer' CHECK (\"role\" IN ('owner', 'approver', 'buyer', 'viewer')),\n  \"created_at\" timestamptz NOT NULL DEFAULT now()\n)",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"workspace_members_ws_user_uidx\" ON \"workspace_members\" (\"workspace_id\", \"user_id\")",
  "CREATE INDEX IF NOT EXISTS \"workspace_members_user_idx\" ON \"workspace_members\" (\"user_id\")",
  "CREATE TABLE IF NOT EXISTS \"workspace_invites\" (\n  \"id\" text PRIMARY KEY NOT NULL,\n  \"workspace_id\" text NOT NULL REFERENCES \"workspaces\"(\"id\") ON DELETE cascade,\n  \"email\" text NOT NULL,\n  \"role\" text NOT NULL DEFAULT 'buyer' CHECK (\"role\" IN ('approver', 'buyer', 'viewer')),\n  \"token_hash\" text NOT NULL,\n  \"invited_by_user_id\" text NOT NULL REFERENCES \"users\"(\"id\") ON DELETE cascade,\n  \"expires_at\" timestamptz NOT NULL,\n  \"accepted_at\" timestamptz,\n  \"revoked_at\" timestamptz,\n  \"created_at\" timestamptz NOT NULL DEFAULT now()\n)",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"workspace_invites_token_hash_uidx\" ON \"workspace_invites\" (\"token_hash\")",
  "CREATE INDEX IF NOT EXISTS \"workspace_invites_ws_email_idx\" ON \"workspace_invites\" (\"workspace_id\", \"email\")",
  "CREATE TABLE IF NOT EXISTS \"sessions\" (\n  \"id\" text PRIMARY KEY NOT NULL,\n  \"user_id\" text NOT NULL REFERENCES \"users\"(\"id\") ON DELETE cascade,\n  \"active_workspace_id\" text REFERENCES \"workspaces\"(\"id\") ON DELETE set null,\n  \"token_hash\" text NOT NULL,\n  \"ip_hash\" text NOT NULL,\n  \"user_agent\" text NOT NULL DEFAULT '',\n  \"expires_at\" timestamptz NOT NULL,\n  \"revoked_at\" timestamptz,\n  \"last_seen_at\" timestamptz NOT NULL DEFAULT now(),\n  \"created_at\" timestamptz NOT NULL DEFAULT now()\n)",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"sessions_token_hash_uidx\" ON \"sessions\" (\"token_hash\")",
  "CREATE INDEX IF NOT EXISTS \"sessions_user_idx\" ON \"sessions\" (\"user_id\")",
  "CREATE INDEX IF NOT EXISTS \"sessions_expires_idx\" ON \"sessions\" (\"expires_at\")",
  "CREATE TABLE IF NOT EXISTS \"email_verification_tokens\" (\n  \"id\" text PRIMARY KEY NOT NULL,\n  \"user_id\" text NOT NULL REFERENCES \"users\"(\"id\") ON DELETE cascade,\n  \"email\" text NOT NULL,\n  \"token_hash\" text NOT NULL,\n  \"expires_at\" timestamptz NOT NULL,\n  \"used_at\" timestamptz,\n  \"created_at\" timestamptz NOT NULL DEFAULT now()\n)",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"email_verify_token_hash_uidx\" ON \"email_verification_tokens\" (\"token_hash\")",
  "CREATE INDEX IF NOT EXISTS \"email_verify_user_idx\" ON \"email_verification_tokens\" (\"user_id\")",
  "CREATE TABLE IF NOT EXISTS \"password_reset_tokens\" (\n  \"id\" text PRIMARY KEY NOT NULL,\n  \"user_id\" text NOT NULL REFERENCES \"users\"(\"id\") ON DELETE cascade,\n  \"token_hash\" text NOT NULL,\n  \"ip_hash\" text NOT NULL,\n  \"expires_at\" timestamptz NOT NULL,\n  \"used_at\" timestamptz,\n  \"created_at\" timestamptz NOT NULL DEFAULT now()\n)",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"password_reset_token_hash_uidx\" ON \"password_reset_tokens\" (\"token_hash\")",
  "CREATE INDEX IF NOT EXISTS \"password_reset_user_idx\" ON \"password_reset_tokens\" (\"user_id\")",
  "CREATE TABLE IF NOT EXISTS \"consent_records\" (\n  \"id\" text PRIMARY KEY NOT NULL,\n  \"user_id\" text NOT NULL REFERENCES \"users\"(\"id\") ON DELETE cascade,\n  \"workspace_id\" text REFERENCES \"workspaces\"(\"id\") ON DELETE set null,\n  \"purpose\" text NOT NULL,\n  \"version\" text NOT NULL,\n  \"granted\" boolean NOT NULL,\n  \"locale\" text NOT NULL DEFAULT 'en',\n  \"ip_hash\" text NOT NULL,\n  \"created_at\" timestamptz NOT NULL DEFAULT now()\n)",
  "CREATE INDEX IF NOT EXISTS \"consent_records_user_purpose_idx\" ON \"consent_records\" (\"user_id\", \"purpose\")",
  "CREATE TABLE IF NOT EXISTS \"rate_limits\" (\n  \"bucket_key\" text NOT NULL,\n  \"window_start\" timestamptz NOT NULL,\n  \"count\" integer NOT NULL DEFAULT 1,\n  \"expires_at\" timestamptz NOT NULL,\n  PRIMARY KEY (\"bucket_key\", \"window_start\")\n)",
  "CREATE INDEX IF NOT EXISTS \"rate_limits_expires_idx\" ON \"rate_limits\" (\"expires_at\")",
  "CREATE TABLE IF NOT EXISTS \"platform_audit_logs\" (\n  \"id\" text PRIMARY KEY NOT NULL,\n  \"workspace_id\" text,\n  \"actor_user_id\" text,\n  \"actor_type\" text NOT NULL,\n  \"actor_label\" text NOT NULL,\n  \"action\" text NOT NULL,\n  \"severity\" text NOT NULL DEFAULT 'info',\n  \"entity_type\" text NOT NULL,\n  \"entity_id\" text NOT NULL,\n  \"request_id\" text NOT NULL,\n  \"ip_hash\" text,\n  \"payload\" jsonb NOT NULL,\n  \"prev_hash\" text,\n  \"integrity_hash\" text NOT NULL,\n  \"created_at\" timestamptz NOT NULL DEFAULT now()\n)",
  "CREATE INDEX IF NOT EXISTS \"platform_audit_ws_created_idx\" ON \"platform_audit_logs\" (\"workspace_id\", \"created_at\")",
  "CREATE INDEX IF NOT EXISTS \"platform_audit_action_idx\" ON \"platform_audit_logs\" (\"action\")",
  "CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()\nRETURNS trigger AS $$\nBEGIN\n  RAISE EXCEPTION 'platform_audit_logs is strictly append-only (% blocked)', TG_OP;\nEND;\n$$ LANGUAGE plpgsql",
  "CREATE OR REPLACE TRIGGER trg_platform_audit_logs_immutable\nBEFORE UPDATE OR DELETE ON \"platform_audit_logs\"\nFOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation()"
];

let initialised: Promise<void> | null = null;

async function initialiseOnce(): Promise<void> {
  const db = getDb();
  for (const statement of [...DDL, ...AUTH_DDL]) {
    await db.execute(sql.raw(statement));
  }
  await seedDatabase(db);
}

/**
 * Memoised: concurrent calls in one server instance share one promise, and
 * later calls return immediately. If initialisation fails (e.g. two cold
 * serverless instances race the first DDL), the memo is cleared and the next
 * call retries — every step is idempotent, so retrying is safe.
 */
export function ensureInitialised(): Promise<void> {
  if (!initialised) {
    initialised = (async () => {
      let lastError: unknown;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await initialiseOnce();
          return;
        } catch (err) {
          lastError = err;
          if (attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
          }
        }
      }
      throw lastError;
    })().catch((err) => {
      initialised = null;
      throw err;
    });
  }
  return initialised;
}
