/**
 * Deterministic money engine.
 *
 * Every amount is an integer number of paise (₹1 = 100 paise). No floats,
 * no LLM arithmetic: the model talks, this code calculates.
 */

export type Paise = number;

function assertPaise(value: number, name: string): void {
  if (!Number.isInteger(value)) {
    throw new Error(`${name} must be integer paise, got ${value}`);
  }
  if (value < 0) {
    throw new Error(`${name} must not be negative, got ${value}`);
  }
}

export interface QuoteBreakdown {
  basePaise: Paise;
  freightPaise: Paise;
  gstPaise: Paise;
}

/** Landed cost per unit = base + freight + GST. */
export function landedCostPaise(q: QuoteBreakdown): Paise {
  assertPaise(q.basePaise, "basePaise");
  assertPaise(q.freightPaise, "freightPaise");
  assertPaise(q.gstPaise, "gstPaise");
  return q.basePaise + q.freightPaise + q.gstPaise;
}

export interface CeilingCheck {
  landedPaise: Paise;
  ceilingPaise: Paise;
  withinCeiling: boolean;
  /** Positive when above the ceiling (the trap amount), else 0. */
  overByPaise: Paise;
  /** Positive when below the ceiling, else 0. */
  underByPaise: Paise;
}

export function checkCeiling(landedPaise: Paise, ceilingPaise: Paise): CeilingCheck {
  assertPaise(landedPaise, "landedPaise");
  assertPaise(ceilingPaise, "ceilingPaise");
  return {
    landedPaise,
    ceilingPaise,
    withinCeiling: landedPaise <= ceilingPaise,
    overByPaise: Math.max(0, landedPaise - ceilingPaise),
    underByPaise: Math.max(0, ceilingPaise - landedPaise),
  };
}

export interface Saving {
  perUnitPaise: Paise;
  totalPaise: Paise;
  quantity: number;
}

/** Saving vs the founder ceiling: (ceiling − best) × quantity. */
export function savingVsCeiling(
  ceilingPaise: Paise,
  bestPaise: Paise,
  quantity: number,
): Saving {
  assertPaise(ceilingPaise, "ceilingPaise");
  assertPaise(bestPaise, "bestPaise");
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error(`quantity must be a positive integer, got ${quantity}`);
  }
  const perUnitPaise = ceilingPaise - bestPaise;
  if (perUnitPaise < 0) {
    throw new Error("best price is above the ceiling; there is no saving to report");
  }
  return { perUnitPaise, totalPaise: perUnitPaise * quantity, quantity };
}

export interface PoolMemberInput {
  founderId: string;
  quantity: number;
}

export interface PoolSummary {
  founderCount: number;
  totalUnits: number;
}

/** Silent pooling totals. Identities never leave this summary. */
export function summarisePool(members: PoolMemberInput[]): PoolSummary {
  let totalUnits = 0;
  for (const m of members) {
    if (!Number.isInteger(m.quantity) || m.quantity <= 0) {
      throw new Error(`pool quantity must be a positive integer, got ${m.quantity}`);
    }
    totalUnits += m.quantity;
  }
  return { founderCount: members.length, totalUnits };
}

/** Total order value at a landed unit price. */
export function orderTotalPaise(landedPaise: Paise, quantity: number): Paise {
  assertPaise(landedPaise, "landedPaise");
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error(`quantity must be a positive integer, got ${quantity}`);
  }
  return landedPaise * quantity;
}

/** ₹15.00 style formatting from integer paise. */
export function formatRupees(paise: Paise): string {
  assertPaise(paise, "paise");
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  return `₹${rupees.toLocaleString("en-IN")}.${String(rest).padStart(2, "0")}`;
}

/** ₹1,100 style whole-rupee formatting; refuses to hide paise. */
export function formatWholeRupees(paise: Paise): string {
  assertPaise(paise, "paise");
  if (paise % 100 !== 0) return formatRupees(paise);
  return `₹${(paise / 100).toLocaleString("en-IN")}`;
}
