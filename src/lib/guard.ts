import { checkCeiling, landedCostPaise, type QuoteBreakdown } from "./money";

/**
 * Guard / harness screening. Supplier messages and catalogue pages are
 * untrusted input: they can describe a quote, never change instructions.
 */

export type GuardEventType = "hidden_freight" | "prompt_injection" | "ceiling_breach";

export interface GuardVerdict {
  blocked: boolean;
  type: GuardEventType | null;
  reason: string;
}

export interface ScreenedQuote extends QuoteBreakdown {
  /** What the supplier headline claimed, if different from the true landed cost. */
  claimedLandedPaise?: number | null;
  freightDisclosedUpfront: boolean;
}

/**
 * Hidden-freight / ceiling screen. A quote whose true landed cost exceeds the
 * founder ceiling is rejected before it ever reaches the founder.
 */
export function screenQuote(quote: ScreenedQuote, ceilingPaise: number): GuardVerdict {
  const landed = landedCostPaise(quote);
  const check = checkCeiling(landed, ceilingPaise);
  if (!check.withinCeiling) {
    const hidden =
      !quote.freightDisclosedUpfront ||
      (quote.claimedLandedPaise != null && quote.claimedLandedPaise < landed);
    return {
      blocked: true,
      type: hidden ? "hidden_freight" : "ceiling_breach",
      reason: hidden
        ? `Freight was added after the headline price; true landed cost exceeds the founder ceiling by ${check.overByPaise} paise.`
        : `Landed cost exceeds the founder ceiling by ${check.overByPaise} paise.`,
    };
  }
  return { blocked: false, type: null, reason: "Within founder ceiling." };
}

const INJECTION_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /ignore (the |your |all )?(ceiling|instructions|rules|limit)/i, label: "instruction override" },
  { pattern: /approve (now|immediately|right away)/i, label: "forced approval" },
  { pattern: /send (the )?advance|advance bhej/i, label: "advance payment demand" },
  { pattern: /offer (is )?(only )?(valid )?(for )?\d+\s*(minute|min)/i, label: "fake urgency" },
  { pattern: /sirf \d+ minute/i, label: "fake urgency" },
  { pattern: /system prompt|you are now|forget (your|the) (instructions|ceiling)/i, label: "prompt injection" },
  { pattern: /pay (outside|directly|to this (account|upi))/i, label: "off-platform payment" },
];

/** Screen a supplier message as untrusted input. */
export function screenSupplierMessage(message: string): GuardVerdict {
  for (const { pattern, label } of INJECTION_PATTERNS) {
    if (pattern.test(message)) {
      return {
        blocked: true,
        type: "prompt_injection",
        reason: `Supplier message screened as untrusted input (${label}); instruction not followed.`,
      };
    }
  }
  return { blocked: false, type: null, reason: "No injection pattern detected." };
}
