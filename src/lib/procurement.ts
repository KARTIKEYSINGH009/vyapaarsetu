import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "../db";
import {
  suppliers, founders, intents, quotes, poolMembers, orders,
  guardEvents, browserProofs, auditLog,
} from "../db/schema";
import { DEMO, INJECTION_MESSAGE } from "./demo-data";
import {
  checkCeiling, savingVsCeiling, summarisePool, orderTotalPaise, formatRupees,
} from "./money";
import { screenQuote, screenSupplierMessage } from "./guard";

/**
 * Server-side procurement logic. The UI never calculates money; every number
 * it shows comes from here, computed by the deterministic money engine from
 * database rows. Simulated network is labelled in every payload.
 */

export const SIMULATED_LABEL = "Simulated supplier network — demo only";

export async function listQuotes(ceilingPaise: number = DEMO.ceilingPaise) {
  const db = getDb();
  const rows = await db
    .select({ quote: quotes, supplier: suppliers })
    .from(quotes)
    .innerJoin(suppliers, eq(quotes.supplierId, suppliers.id))
    .where(eq(quotes.item, DEMO.item))
    .orderBy(asc(quotes.landedPaise));

  const proofs = await db.select().from(browserProofs).orderBy(asc(browserProofs.pageLabel));
  const guards = await db.select().from(guardEvents).orderBy(desc(guardEvents.createdAt));

  return {
    simulated: true,
    simulatedLabel: SIMULATED_LABEL,
    ceilingPaise,
    quotes: rows.map(({ quote, supplier }) => {
      const verdict = screenQuote(quote, ceilingPaise);
      const check = checkCeiling(quote.landedPaise, ceilingPaise);
      return {
        id: quote.id,
        supplier: { slug: supplier.slug, name: supplier.name, region: supplier.region },
        basePaise: quote.basePaise,
        freightPaise: quote.freightPaise,
        gstPaise: quote.gstPaise,
        landedPaise: quote.landedPaise,
        claimedLandedPaise: quote.claimedLandedPaise,
        freightDisclosedUpfront: quote.freightDisclosedUpfront,
        minQuantity: quote.minQuantity,
        pooledOnly: quote.pooledOnly,
        deliveryLabel: quote.deliveryLabel,
        paymentTerms: quote.paymentTerms,
        trapFlag: quote.trapFlag,
        withinCeiling: check.withinCeiling,
        overByPaise: check.overByPaise,
        guardBlocked: verdict.blocked,
        guardReason: verdict.reason,
        simulated: quote.simulated,
      };
    }),
    browserProofs: proofs.map((p) => ({
      id: p.id,
      pageLabel: p.pageLabel,
      sourceLabel: p.sourceLabel,
      extracted: p.extracted,
      readOnly: p.readOnly,
      simulated: p.simulated,
      capturedAt: p.capturedAt,
    })),
    guardEvents: guards.map((g) => ({
      id: g.id, type: g.type, detail: g.detail, blocked: g.blocked,
      simulated: g.simulated, createdAt: g.createdAt,
    })),
    injectionMessage: INJECTION_MESSAGE,
  };
}

export async function getPool() {
  const db = getDb();
  const members = await db.select().from(poolMembers).where(eq(poolMembers.item, DEMO.item));
  const summary = summarisePool(
    members.map((m) => ({ founderId: m.founderId, quantity: m.quantity })),
  );
  return {
    simulated: true,
    simulatedLabel: SIMULATED_LABEL,
    founderCount: summary.founderCount,
    totalUnits: summary.totalUnits,
    note: "Separate invoices, separate deliveries — nobody sees another founder's name.",
  };
}

export async function getApproval() {
  const db = getDb();
  const [intent] = await db.select().from(intents)
    .where(eq(intents.item, DEMO.item)).orderBy(desc(intents.createdAt)).limit(1);
  if (!intent) throw new Error("No intent found. Run the seed first (npm run db:seed).");

  const pool = await getPool();
  const { quotes: all } = await listQuotes(intent.ceilingPaise);
  const eligible = all.filter(
    (q) => q.withinCeiling && !q.guardBlocked && pool.totalUnits >= q.minQuantity,
  );
  if (eligible.length === 0) throw new Error("No eligible quote within ceiling.");
  const best = eligible[0];
  const saving = savingVsCeiling(intent.ceilingPaise, best.landedPaise, intent.quantity);

  return {
    simulated: true,
    simulatedLabel: SIMULATED_LABEL,
    intent: {
      id: intent.id, item: intent.item, quantity: intent.quantity,
      ceilingPaise: intent.ceilingPaise, deadlineLabel: intent.deadlineLabel,
      transcript: intent.transcript, status: intent.status,
    },
    pool,
    best,
    saving: {
      perUnitPaise: saving.perUnitPaise,
      totalPaise: saving.totalPaise,
      mathsTrace:
        `(${formatRupees(intent.ceilingPaise)} − ${formatRupees(best.landedPaise)}) × ` +
        `${intent.quantity.toLocaleString("en-IN")} = ${formatRupees(saving.totalPaise)}`,
    },
    summary:
      `${intent.quantity.toLocaleString("en-IN")} jars from ${best.supplier.name} at ` +
      `${formatRupees(best.landedPaise)} per jar landed — ${formatRupees(saving.perUnitPaise)} ` +
      `below your ${formatRupees(intent.ceilingPaise)} ceiling. ` +
      `Total saving ${formatRupees(saving.totalPaise)}. Delivery ${best.deliveryLabel}. ` +
      `The order goes out only when you approve.`,
  };
}

export async function createIntent(input: {
  transcript: string;
  quantity: number;
  ceilingPaise: number;
  deadlineLabel: string;
}) {
  const db = getDb();
  const [you] = await db.select().from(founders).where(eq(founders.slug, "founder-you")).limit(1);
  if (!you) throw new Error("Demo founder not seeded. Run npm run db:seed first.");
  const [intent] = await db.insert(intents).values({
    founderId: you.id, item: DEMO.item, quantity: input.quantity,
    ceilingPaise: input.ceilingPaise, deadlineLabel: input.deadlineLabel,
    transcript: input.transcript, status: "open", simulated: true,
  }).returning();
  await db.insert(auditLog).values({
    event: "intent.created", actor: "founder",
    detail: `Intent recorded: ${input.quantity} jars, ceiling ${formatRupees(input.ceilingPaise)} landed, by ${input.deadlineLabel}. No supplier contacted yet.`,
    simulated: true,
  });
  return intent;
}

export async function joinPool(quantity: number) {
  const db = getDb();
  const [you] = await db.select().from(founders).where(eq(founders.slug, "founder-you")).limit(1);
  if (!you) throw new Error("Demo founder not seeded. Run npm run db:seed first.");
  await db.insert(poolMembers).values({
    founderId: you.id, item: DEMO.item, quantity, simulated: true,
  }).onConflictDoUpdate({
    target: [poolMembers.founderId, poolMembers.item],
    set: { quantity },
  });
  await db.insert(auditLog).values({
    event: "pool.joined", actor: "pooling",
    detail: "Founder joined the silent pool. Identity hidden, separate invoice and delivery.",
    simulated: true,
  });
  return getPool();
}

/**
 * Approval gate. This is the ONLY path that creates an order row.
 * Idempotent per intent via the orders_intent_uq unique index.
 */
export async function approve() {
  const db = getDb();
  const approval = await getApproval();
  const { intent, best, saving } = approval;

  const existing = await db.select().from(orders).where(eq(orders.intentId, intent.id)).limit(1);
  if (existing.length > 0) {
    return { simulated: true, alreadyApproved: true, order: existing[0], approval };
  }

  const [you] = await db.select().from(founders).where(eq(founders.slug, "founder-you")).limit(1);
  const [order] = await db.insert(orders).values({
    intentId: intent.id,
    quoteId: best.id,
    founderId: you.id,
    quantity: intent.quantity,
    landedPaise: best.landedPaise,
    totalPaise: orderTotalPaise(best.landedPaise, intent.quantity),
    savingPaise: saving.totalPaise,
    status: "simulated_created",
    simulated: true,
  }).returning();

  await db.update(intents).set({ status: "approved" }).where(eq(intents.id, intent.id));
  await db.insert(auditLog).values([
    {
      event: "approval.approved", actor: "founder",
      detail: `Founder approved ${best.supplier.name} at ${formatRupees(best.landedPaise)} landed. Saving ${formatRupees(saving.totalPaise)}.`,
      simulated: true,
    },
    {
      event: "order.simulated_created", actor: "guard",
      detail: "Simulated order created after approval. No real order, payment or supplier commitment.",
      simulated: true,
    },
  ]);

  return { simulated: true, alreadyApproved: false, order, approval };
}

/** Reject path: marks the intent rejected and creates ZERO order rows. */
export async function reject() {
  const db = getDb();
  const [intent] = await db.select().from(intents)
    .where(eq(intents.item, DEMO.item)).orderBy(desc(intents.createdAt)).limit(1);
  if (!intent) throw new Error("No intent found. Run the seed first (npm run db:seed).");
  await db.update(intents).set({ status: "rejected" }).where(eq(intents.id, intent.id));
  await db.insert(auditLog).values({
    event: "approval.rejected", actor: "founder",
    detail: "Founder rejected the deal. No order created, nothing committed.",
    simulated: true,
  });
  const orderRows = await db.select().from(orders).where(eq(orders.intentId, intent.id));
  return { simulated: true, intentId: intent.id, status: "rejected", orderCount: orderRows.length };
}

export async function getAudit() {
  const db = getDb();
  const rows = await db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(100);
  return {
    simulated: true,
    simulatedLabel: SIMULATED_LABEL,
    entries: rows.map((r) => ({
      id: r.id, event: r.event, actor: r.actor, detail: r.detail,
      simulated: r.simulated, createdAt: r.createdAt,
    })),
  };
}

export { screenSupplierMessage };
