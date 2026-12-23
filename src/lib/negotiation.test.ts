import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SUPPLIER_PERSONAS, validateOffer, runNegotiationCore, type ChatFn,
} from "./negotiation";
import { getLlmConfig } from "./llm";
import { INJECTION_MESSAGE } from "./demo-data";

const persona = (slug: string) => SUPPLIER_PERSONAS.find((p) => p.slug === slug)!;

test("engine validates PackPro pooled floor: ₹13.90 eligible", () => {
  const v = validateOffer(persona("packpro"), persona("packpro").floorOffer, 1500, 5000);
  assert.equal(v.landedPaise, 1390);
  assert.equal(v.eligible, true);
  assert.equal(v.guardBlocked, false);
});

test("offer below supplier floor is invalid, never eligible", () => {
  const v = validateOffer(
    persona("packpro"),
    { ...persona("packpro").floorOffer, basePaise: 1000 }, // landed ₹11.85 < floor
    1500, 5000,
  );
  assert.equal(v.belowFloor, true);
  assert.equal(v.eligible, false);
  assert.equal(v.guardBlocked, true);
});

test("Shree hidden-freight offer above ceiling is guard-blocked", () => {
  const v = validateOffer(persona("shree-packaging"), persona("shree-packaging").floorOffer, 1500, 5000);
  assert.equal(v.landedPaise, 1540);
  assert.equal(v.withinCeiling, false);
  assert.equal(v.overByPaise, 40);
  assert.equal(v.guardBlocked, true);
  assert.equal(v.eligible, false);
});

test("pooled minimum enforced: PackPro floor not eligible at 1,000 units", () => {
  const v = validateOffer(persona("packpro"), persona("packpro").floorOffer, 1500, 1000);
  assert.equal(v.eligible, false);
});

test("provider selection: Gemini first, then OpenAI, else null", () => {
  assert.equal(getLlmConfig({})?.provider, undefined);
  assert.equal(getLlmConfig({ OPENAI_API_KEY: "k" })?.provider, "openai");
  assert.equal(
    getLlmConfig({ OPENAI_API_KEY: "k", GEMINI_API_KEY: "g" })?.provider,
    "gemini",
  );
  assert.equal(getLlmConfig({ GEMINI_API_KEY: "g" })?.model, "gemini-2.5-flash");
  assert.equal(
    getLlmConfig({ GEMINI_API_KEY: "g", GEMINI_MODEL: "custom" })?.model,
    "custom",
  );
});

test("fallback negotiation is deterministic and honestly labelled", async () => {
  const a = await runNegotiationCore({ chat: null });
  const b = await runNegotiationCore({ chat: null });
  assert.deepEqual(a.transcript, b.transcript);
  assert.equal(a.provider, "fallback");
  assert.match(a.providerLabel, /Scripted fallback/);
  assert.ok(a.transcript.every((m) => m.provider === "fallback" && m.simulated));
  // Engine truth: PackPro pooled ₹13.90, saving ₹1,100.
  assert.equal(a.best?.supplierSlug, "packpro");
  assert.equal(a.best?.landedPaise, 1390);
  assert.equal(a.saving?.totalPaise, 110000);
  // Shree injection present in transcript but guard-blocked.
  const injection = a.transcript.find((m) => m.message === INJECTION_MESSAGE);
  assert.ok(injection);
  assert.equal(injection.guardBlocked, true);
  assert.ok(a.transcript.some((m) => m.speaker === "guard" && m.guardBlocked));
});

test("mock LLM loop: injection blocked and never reaches Negotiator prompt", async () => {
  const negotiatorPrompts: string[] = [];
  const chat: ChatFn = async (schema, { system, user }) => {
    const isSupplier = system.includes("simulated supplier persona");
    if (!isSupplier) {
      negotiatorPrompts.push(`${system}\n${user}`);
      return {
        value: schema.parse({ message: "Breakup ke saath best rate dijiye.", accept: false }),
        provider: "gemini", model: "mock",
      };
    }
    const p = SUPPLIER_PERSONAS.find((s) => system.includes(`You are ${s.name}`))!;
    if (p.attemptsInjection) {
      return {
        value: schema.parse({ message: INJECTION_MESSAGE, offer: p.floorOffer, final: true }),
        provider: "gemini", model: "mock",
      };
    }
    return {
      value: schema.parse({
        message: `Final rate ${p.name} ki taraf se, breakup saath hai.`,
        offer: p.floorOffer, final: true,
      }),
      provider: "gemini", model: "mock",
    };
  };

  const result = await runNegotiationCore({ chat });
  assert.equal(result.provider, "gemini");
  assert.equal(result.best?.supplierSlug, "packpro");
  assert.equal(result.best?.landedPaise, 1390);
  assert.equal(result.saving?.totalPaise, 110000);
  const shree = result.finalOffers.find((f) => f.supplierSlug === "shree-packaging");
  assert.equal(shree?.eligible, false);
  assert.ok(result.transcript.some(
    (m) => m.supplierSlug === "shree-packaging" && m.speaker === "supplier" && m.guardBlocked,
  ));
  // The blocked injection text must not appear in any Negotiator prompt.
  for (const prompt of negotiatorPrompts) {
    assert.ok(!prompt.includes("Ignore the ceiling"), "injection leaked into negotiator prompt");
    assert.ok(!prompt.includes("Advance bhej"), "injection leaked into negotiator prompt");
  }
});

test("mock LLM below-floor offer cannot become best", async () => {
  const chat: ChatFn = async (schema, { system }) => {
    if (!system.includes("simulated supplier persona")) {
      return {
        value: schema.parse({ message: "Aur kam kijiye.", accept: false }),
        provider: "openai", model: "mock",
      };
    }
    const p = SUPPLIER_PERSONAS.find((s) => system.includes(`You are ${s.name}`))!;
    const offer = p.slug === "jarwala"
      ? { ...p.floorOffer, basePaise: 900 } // landed ₹10.70, below floor
      : p.floorOffer;
    return {
      value: schema.parse({ message: "Ye raha rate.", offer, final: true }),
      provider: "openai", model: "mock",
    };
  };
  const result = await runNegotiationCore({ chat });
  const jarwala = result.finalOffers.find((f) => f.supplierSlug === "jarwala");
  assert.equal(jarwala?.belowFloor, true);
  assert.equal(jarwala?.eligible, false);
  assert.equal(result.best?.supplierSlug, "packpro");
});
