import {
  pgTable, uuid, text, integer, boolean, timestamp, jsonb, uniqueIndex, index,
} from "drizzle-orm/pg-core";

/**
 * VyapaarSetu schema. All money is integer paise.
 * `simulated` flags are honest labels: the January demo supplier network is
 * simulated at the DB, API and UI layers. No real order/payment occurs.
 */

export const suppliers = pgTable("suppliers", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  region: text("region").notNull(),
  simulated: boolean("simulated").notNull().default(true),
  consentStatus: text("consent_status").notNull().default("simulated_opt_in"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const founders = pgTable("founders", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  displayName: text("display_name").notNull(),
  region: text("region").notNull(),
  language: text("language").notNull().default("hi"),
  simulated: boolean("simulated").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const intents = pgTable("intents", {
  id: uuid("id").primaryKey().defaultRandom(),
  founderId: uuid("founder_id").notNull().references(() => founders.id),
  item: text("item").notNull(),
  quantity: integer("quantity").notNull(),
  ceilingPaise: integer("ceiling_paise").notNull(),
  deadlineLabel: text("deadline_label").notNull(),
  transcript: text("transcript").notNull(),
  status: text("status").notNull().default("open"), // open | approved | rejected
  simulated: boolean("simulated").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const quotes = pgTable("quotes", {
  id: uuid("id").primaryKey().defaultRandom(),
  supplierId: uuid("supplier_id").notNull().references(() => suppliers.id),
  item: text("item").notNull(),
  basePaise: integer("base_paise").notNull(),
  freightPaise: integer("freight_paise").notNull(),
  gstPaise: integer("gst_paise").notNull(),
  landedPaise: integer("landed_paise").notNull(),
  claimedLandedPaise: integer("claimed_landed_paise"),
  freightDisclosedUpfront: boolean("freight_disclosed_upfront").notNull().default(true),
  minQuantity: integer("min_quantity").notNull().default(1),
  pooledOnly: boolean("pooled_only").notNull().default(false),
  deliveryLabel: text("delivery_label").notNull(),
  paymentTerms: text("payment_terms").notNull(),
  trapFlag: text("trap_flag"), // e.g. hidden_freight
  simulated: boolean("simulated").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("quotes_supplier_item_uq").on(t.supplierId, t.item)]);

export const poolMembers = pgTable("pool_members", {
  id: uuid("id").primaryKey().defaultRandom(),
  founderId: uuid("founder_id").notNull().references(() => founders.id),
  intentId: uuid("intent_id").references(() => intents.id),
  item: text("item").notNull(),
  quantity: integer("quantity").notNull(),
  simulated: boolean("simulated").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("pool_members_founder_item_uq").on(t.founderId, t.item)]);

export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  intentId: uuid("intent_id").notNull().references(() => intents.id),
  quoteId: uuid("quote_id").notNull().references(() => quotes.id),
  founderId: uuid("founder_id").notNull().references(() => founders.id),
  quantity: integer("quantity").notNull(),
  landedPaise: integer("landed_paise").notNull(),
  totalPaise: integer("total_paise").notNull(),
  savingPaise: integer("saving_paise").notNull(),
  status: text("status").notNull().default("simulated_created"),
  simulated: boolean("simulated").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("orders_intent_uq").on(t.intentId)]);

export const guardEvents = pgTable("guard_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  type: text("type").notNull(), // hidden_freight | prompt_injection | ceiling_breach
  supplierId: uuid("supplier_id").references(() => suppliers.id),
  detail: text("detail").notNull(),
  blocked: boolean("blocked").notNull().default(true),
  simulated: boolean("simulated").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const browserProofs = pgTable("browser_proofs", {
  id: uuid("id").primaryKey().defaultRandom(),
  supplierId: uuid("supplier_id").notNull().references(() => suppliers.id),
  pageLabel: text("page_label").notNull(),
  sourceLabel: text("source_label").notNull(),
  extracted: jsonb("extracted").notNull(),
  readOnly: boolean("read_only").notNull().default(true),
  simulated: boolean("simulated").notNull().default(true),
  capturedAt: timestamp("captured_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("browser_proofs_supplier_page_uq").on(t.supplierId, t.pageLabel)]);

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  event: text("event").notNull(),
  actor: text("actor").notNull(),
  detail: text("detail").notNull(),
  metadata: jsonb("metadata"),
  simulated: boolean("simulated").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Negotiation transcript. Supplier personas are simulated; `provider` records
 * who actually produced each message: a live LLM (gemini/openai) or the
 * deterministic scripted fallback. Fallback rows are never LLM output.
 */
export const negotiationMessages = pgTable("negotiation_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id").notNull().defaultRandom(),
  intentId: uuid("intent_id").references(() => intents.id),
  supplierSlug: text("supplier_slug").notNull(),
  round: integer("round").notNull(),
  speaker: text("speaker").notNull(), // negotiator | supplier | guard
  message: text("message").notNull(),
  offerBasePaise: integer("offer_base_paise"),
  offerFreightPaise: integer("offer_freight_paise"),
  offerGstPaise: integer("offer_gst_paise"),
  offerClaimedLandedPaise: integer("offer_claimed_landed_paise"),
  offerMinQuantity: integer("offer_min_quantity"),
  landedPaise: integer("landed_paise"), // engine-computed, never agent-claimed
  guardBlocked: boolean("guard_blocked").notNull().default(false),
  provider: text("provider").notNull(), // gemini | openai | fallback
  simulated: boolean("simulated").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("negotiation_messages_run_idx").on(t.runId),
  index("negotiation_messages_created_idx").on(t.createdAt),
]);
