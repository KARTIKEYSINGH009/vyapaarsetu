import { test } from "node:test";
import assert from "node:assert/strict";
import {
  landedCostPaise,
  checkCeiling,
  savingVsCeiling,
  summarisePool,
  orderTotalPaise,
  formatRupees,
  formatWholeRupees,
} from "./money";

// Canonical demo numbers: ceiling ₹15.00, best ₹13.90, 1,000 jars, saving ₹1,100.
const CEILING = 1500;
const BEST = 1390;

test("landed cost = base + freight + GST (PackPro pooled ₹13.90)", () => {
  assert.equal(landedCostPaise({ basePaise: 1205, freightPaise: 100, gstPaise: 85 }), BEST);
});

test("landed cost: JarWala ₹14.60 and Shree ₹15.40", () => {
  assert.equal(landedCostPaise({ basePaise: 1290, freightPaise: 85, gstPaise: 85 }), 1460);
  assert.equal(landedCostPaise({ basePaise: 1360, freightPaise: 95, gstPaise: 85 }), 1540);
});

test("ceiling check: ₹13.90 and ₹14.60 pass, ₹15.40 is rejected over by ₹0.40", () => {
  assert.equal(checkCeiling(BEST, CEILING).withinCeiling, true);
  assert.equal(checkCeiling(1460, CEILING).withinCeiling, true);
  const shree = checkCeiling(1540, CEILING);
  assert.equal(shree.withinCeiling, false);
  assert.equal(shree.overByPaise, 40);
  assert.equal(checkCeiling(BEST, CEILING).underByPaise, 110);
});

test("saving = (₹15.00 − ₹13.90) × 1,000 = ₹1,100 exactly", () => {
  const s = savingVsCeiling(CEILING, BEST, 1000);
  assert.equal(s.perUnitPaise, 110);
  assert.equal(s.totalPaise, 110000);
  assert.equal(formatWholeRupees(s.totalPaise), "₹1,100");
});

test("pooling: five founders × 1,000 = 5,000 units", () => {
  const pool = summarisePool(
    ["a", "b", "c", "d", "e"].map((founderId) => ({ founderId, quantity: 1000 })),
  );
  assert.deepEqual(pool, { founderCount: 5, totalUnits: 5000 });
});

test("order total at ₹13.90 × 1,000 jars", () => {
  assert.equal(orderTotalPaise(BEST, 1000), 1390000);
  assert.equal(formatWholeRupees(1390000), "₹13,900");
});

test("formatting keeps paise visible", () => {
  assert.equal(formatRupees(1500), "₹15.00");
  assert.equal(formatRupees(1390), "₹13.90");
  assert.equal(formatRupees(110), "₹1.10");
});

test("floats and negatives are refused, never rounded silently", () => {
  assert.throws(() => landedCostPaise({ basePaise: 12.5, freightPaise: 0, gstPaise: 0 }));
  assert.throws(() => checkCeiling(-1, CEILING));
  assert.throws(() => savingVsCeiling(CEILING, 1540, 1000));
  assert.throws(() => savingVsCeiling(CEILING, BEST, 0));
});
