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

let initialised: Promise<void> | null = null;

async function initialiseOnce(): Promise<void> {
  const db = getDb();
  for (const statement of DDL) {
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
