"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AgentAvatar, { AGENTS, type AgentState } from "./AgentAvatar";
import CountUpPrice from "./CountUpPrice";
import { formatRupees, formatWholeRupees } from "../lib/money";

/**
 * VyapaarSetu flow: Home → Plan → Live → Pool → Blocked → Approve → Done.
 * Every number on screen comes from the API (deterministic money engine +
 * Neon rows). The UI displays; it never calculates money. No TTS/audio:
 * the approval summary is a text transcript with word highlighting.
 */

type Step = "home" | "plan" | "live" | "pool" | "blocked" | "approve" | "done";

interface Quote {
  id: string;
  supplier: { slug: string; name: string; region: string };
  basePaise: number; freightPaise: number; gstPaise: number; landedPaise: number;
  claimedLandedPaise: number | null; freightDisclosedUpfront: boolean;
  minQuantity: number; pooledOnly: boolean;
  deliveryLabel: string; paymentTerms: string; trapFlag: string | null;
  withinCeiling: boolean; overByPaise: number;
  guardBlocked: boolean; guardReason: string; simulated: boolean;
}
interface Proof {
  id: string; pageLabel: string; sourceLabel: string;
  extracted: Record<string, unknown>; readOnly: boolean; simulated: boolean; capturedAt: string;
}
interface QuotesPayload {
  simulated: boolean; simulatedLabel: string; ceilingPaise: number;
  quotes: Quote[]; browserProofs: Proof[];
  guardEvents: Array<{ id: string; type: string; detail: string; blocked: boolean }>;
  injectionMessage: string;
}
interface ApprovalPayload {
  simulated: boolean; simulatedLabel: string;
  intent: { id: string; quantity: number; ceilingPaise: number; deadlineLabel: string; transcript: string; status: string };
  pool: { founderCount: number; totalUnits: number; note: string };
  best: Quote;
  saving: { perUnitPaise: number; totalPaise: number; mathsTrace: string };
  hindiSummary: string;
}
interface AuditPayload {
  simulated: boolean;
  entries: Array<{ id: string; event: string; actor: string; detail: string; createdAt: string }>;
}
interface NegotiationMessage {
  supplierSlug: string; supplierName: string; round: number;
  speaker: "negotiator" | "supplier" | "guard";
  message: string;
  offer: { basePaise: number; freightPaise: number; gstPaise: number } | null;
  landedPaise: number | null;
  guardBlocked: boolean; guardReason: string | null;
  provider: string; simulated: boolean;
}
interface NegotiationPayload {
  provider: string; providerLabel: string; model: string | null;
  simulated: boolean; simulatedLabel: string;
  transcript: NegotiationMessage[];
  finalOffers: Array<{
    supplierSlug: string; supplierName: string; landedPaise: number;
    eligible: boolean; guardBlocked: boolean; guardReason: string;
  }>;
  best: { supplierName: string; landedPaise: number } | null;
  saving: { totalPaise: number; mathsTrace: string } | null;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json" } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message ?? `Request failed (${res.status})`);
  }
  return data as T;
}

// Agent order: Lead, Sourcing, Negotiator, Pooling, Benchmark, Guard.
const STEP_STATES: Record<Step, AgentState[]> = {
  home: ["idle", "idle", "idle", "idle", "idle", "idle"],
  plan: ["working", "thinking", "idle", "idle", "idle", "waiting"],
  live: ["working", "working", "working", "thinking", "working", "waiting"],
  pool: ["working", "done", "working", "working", "done", "waiting"],
  blocked: ["working", "done", "done", "done", "done", "blocked"],
  approve: ["waiting", "done", "done", "done", "done", "waiting"],
  done: ["done", "done", "done", "done", "done", "done"],
};

export default function VyapaarSetuApp() {
  const [step, setStep] = useState<Step>("home");
  const [quotes, setQuotes] = useState<QuotesPayload | null>(null);
  const [approval, setApproval] = useState<ApprovalPayload | null>(null);
  const [audit, setAudit] = useState<AuditPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [proofOpen, setProofOpen] = useState(false);
  const [injectionShown, setInjectionShown] = useState(false);
  const [summaryWords, setSummaryWords] = useState(-1);
  const [rejected, setRejected] = useState(false);
  const [negotiation, setNegotiation] = useState<NegotiationPayload | null>(null);
  const [negotiating, setNegotiating] = useState(false);
  const [example, setExample] = useState<"jars" | "boxes">("jars");
  const [composerOpen, setComposerOpen] = useState(false);

  const load = useCallback(async (): Promise<boolean> => {
    try {
      const [q, a] = await Promise.all([
        fetchJson<QuotesPayload>("/api/quotes"),
        fetchJson<ApprovalPayload>("/api/approval"),
      ]);
      setQuotes(q);
      setApproval(a);
      setError(null);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "API se data nahi aaya.");
      return false;
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (step !== "live" || negotiation) return;
    fetchJson<NegotiationPayload>("/api/negotiate")
      .then(setNegotiation)
      .catch(() => { /* trigger button below still works / error card shows */ });
  }, [step, negotiation]);

  const startNegotiation = async () => {
    setNegotiating(true);
    try {
      setNegotiation(await fetchJson<NegotiationPayload>("/api/negotiate", { method: "POST", body: "{}" }));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Negotiation nahi chali.");
    } finally {
      setNegotiating(false);
    }
  };

  useEffect(() => {
    if (step !== "blocked") return;
    const t = setTimeout(() => setInjectionShown(true), 700);
    return () => clearTimeout(t);
  }, [step]);

  const best = approval?.best;
  const trapQuote = useMemo(
    () => quotes?.quotes.find((q) => q.guardBlocked) ?? null,
    [quotes],
  );
  const liveQuotes = useMemo(
    () => (quotes?.quotes ?? []).filter((q) => !q.pooledOnly),
    [quotes],
  );

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    try { await fn(); } catch (err) {
      setError(err instanceof Error ? err.message : "Kuch galat hua.");
    } finally { setBusy(false); }
  }

  const startIntent = () => act(async () => {
    await fetchJson("/api/intent", {
      method: "POST",
      body: JSON.stringify({
        transcript: "1,000 food-grade jars, below ₹15 landed, by Friday.",
        quantity: 1000, ceilingPaise: 1500, deadlineLabel: "Friday",
      }),
    });
    await load();
    setStep("plan");
  });

  const startDemo = () => act(async () => {
    if (approval || (await load())) setStep("plan");
  });

  const joinPool = () => act(async () => {
    await fetchJson("/api/pool/join", { method: "POST", body: JSON.stringify({ quantity: 1000 }) });
    await load();
    setStep("pool");
  });

  const approveDeal = () => act(async () => {
    await fetchJson("/api/approve", { method: "POST", body: "{}" });
    setAudit(await fetchJson<AuditPayload>("/api/audit"));
    setStep("done");
  });

  const rejectDeal = () => act(async () => {
    await fetchJson("/api/reject", { method: "POST", body: "{}" });
    setRejected(true);
    setAudit(await fetchJson<AuditPayload>("/api/audit"));
    setStep("done");
  });

  const playSummary = () => {
    if (!approval) return;
    const words = approval.hindiSummary.split(" ").length;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSummaryWords(words);
      return;
    }
    setSummaryWords(0);
    let i = 0;
    const timer = setInterval(() => {
      i += 1;
      setSummaryWords(i);
      if (i >= words) clearInterval(timer);
    }, 160);
  };

  const states = STEP_STATES[step];

  // Landing story card (Gemini Option C): display API/engine values only.
  // If /api/approval + /api/quotes have not loaded (or failed), fall back to
  // the canonical demo values, labelled as demo. UI never calculates money.
  const proof = approval && best
    ? {
        ceilingPaise: approval.intent.ceilingPaise,
        bestPaise: best.landedPaise,
        bestName: best.supplier.name,
        trapPaise: trapQuote?.landedPaise ?? 1540,
        trapName: trapQuote?.supplier.name ?? "Shree",
        quantity: approval.intent.quantity,
        savingPaise: approval.saving.totalPaise,
        label: `Live engine numbers · ${approval.simulatedLabel}`,
      }
    : {
        ceilingPaise: 1500,
        bestPaise: 1390,
        bestName: "PackPro",
        trapPaise: 1540,
        trapName: "Shree",
        quantity: 1000,
        savingPaise: 110000,
        label: "Demo numbers · simulated supplier network",
      };

  const teamRow = (
    <section className="team" aria-label="Agent team">
      {AGENTS.map((agent, i) => (
        <AgentAvatar key={agent.name} agent={agent} state={states[i]} delay={-i * 0.6} />
      ))}
    </section>
  );

  return (
    <main className="shell">
      <header className={step === "home" ? "topbar topbar-home" : "topbar"}>
        <div className="wordmark">VyapaarSetu<span className="coral-dot" /></div>
        {step === "home" ? (
          <span className="sim-pill">Simulated demo</span>
        ) : (
          <div className="status-line">
            {step === "approve" ? "Waiting for your approval"
              : step === "done" ? (rejected ? "Deal rejected — nothing committed" : "Order placed after your approval")
              : "Team kaam par hai"}
          </div>
        )}
      </header>

      {step !== "home" && teamRow}

      {error && step !== "home" && (
        <div className="error-card" role="alert">
          <strong>Data load nahi hua.</strong> {error}
          <div className="fine">Neon DATABASE_URL set karke seed chalana hoga — setup README mein hai.</div>
        </div>
      )}

      {step === "home" && (
        <section className="screen landing">
          <h1>Stop overpaying for small orders.</h1>
          <p className="lede">
            6 AI agents pool, check freight &amp; wait for your Approve.
          </p>

          <div className="story-agents" aria-label="Six AI agents">
            {AGENTS.map((agent, i) => (
              <AgentAvatar key={agent.name} agent={agent} state="idle" size={92} delay={-i * 0.6} />
            ))}
          </div>

          <div className="story-card" aria-label="Demo saving story">
            <div className="story-hairline" />
            <div className="story-row trap-row">
              <span className="story-label">
                {proof.trapName} <span className="blocked-word">Blocked</span>
                <span className="story-sub">hidden freight</span>
              </span>
              <span className="story-price mono struck">{formatRupees(proof.trapPaise)}</span>
            </div>
            <div className="story-row">
              <span className="story-label">
                {proof.bestName} pooled
                <span className="story-sub">5 founders · 5,000 units</span>
              </span>
              <span className="story-price mono">{formatRupees(proof.bestPaise)}</span>
            </div>
            <div className="story-row save-row">
              <span className="story-label">You save</span>
              <span className="story-price saved mono">{formatWholeRupees(proof.savingPaise)}</span>
            </div>
            <div className="story-meta mono">
              {proof.quantity.toLocaleString("en-IN")} jars · {formatRupees(proof.ceilingPaise)} ceiling
            </div>
            <div className="fine story-source">{proof.label}</div>
          </div>

          <div className="landing-actions">
            <button className="btn coral pill-btn" disabled={busy} onClick={startDemo}>
              {busy ? "Team ko bhej rahe hain…" : "Watch agents work"}
            </button>
            <button
              type="button"
              className="btn oat pill-btn"
              aria-expanded={composerOpen}
              onClick={() => setComposerOpen((open) => !open)}
            >
              Send a voice note
            </button>
          </div>

          {composerOpen && (
            <div className="composer-wrap">
              <div className="composer" aria-label="Voice note composer">
                <span className="composer-plus" aria-hidden="true">+</span>
                <span className="composer-placeholder">
                  {example === "jars" ? "1,000 jars below ₹15..." : "500 boxes, Friday tak..."}
                </span>
                <button
                  type="button"
                  className="composer-voice"
                  disabled={busy}
                  onClick={startIntent}
                  aria-label="Send demo voice-note intent"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
              <div className="chips" aria-label="Example voice notes">
                <button
                  type="button"
                  className={`chip${example === "jars" ? " active" : ""}`}
                  onClick={() => setExample("jars")}
                >
                  1,000 jars, ₹15 ke neeche
                </button>
                <button
                  type="button"
                  className={`chip${example === "boxes" ? " active" : ""}`}
                  onClick={() => setExample("boxes")}
                >
                  500 boxes, Friday tak
                </button>
              </div>
              <p className="fine landing-note">
                {example === "boxes"
                  ? "Example hai — demo flow abhi jars par live hai. "
                  : ""}
                Asli mic recording abhi wired nahi hai — coral button demo intent bhejta hai,
                recording ka natak nahi karta.
              </p>
            </div>
          )}

          <p className="trust-strip">
            Simulated suppliers · Nothing commits without Approve
          </p>
        </section>
      )}

      {step === "plan" && approval && (
        <section className="screen">
          <p className="kicker">Plan gate</p>
          <h2>Suna. Ye raha plan — shuru karne se pehle check kar lo.</h2>
          <div className="plan-card">
            <div className="plan-row"><span>Item</span><b>Food-grade jars</b></div>
            <div className="plan-row"><span>Quantity</span><b className="mono">{approval.intent.quantity.toLocaleString("en-IN")} units</b></div>
            <div className="plan-row"><span>Ceiling (landed)</span><b className="mono">{formatRupees(approval.intent.ceilingPaise)} / unit</b></div>
            <div className="plan-row"><span>Deadline</span><b>{approval.intent.deadlineLabel}</b></div>
            <div className="plan-row"><span>Pooling with nearby founders</span><b>On</b></div>
          </div>
          <p className="fine">Abhi kisi supplier ko message nahi gaya. Start dabane par hi team chalegi.</p>
          <button className="btn coral" onClick={() => setStep("live")}>Start karo</button>
        </section>
      )}

      {step === "live" && quotes && approval && (
        <section className="screen">
          <p className="kicker">Live negotiation</p>
          <h2>Team kaam par hai. Quotes aa rahe hain.</h2>
          <p className="sim-label">{quotes.simulatedLabel}</p>
          {liveQuotes.map((q) => (
            <article key={q.id} className={`quote-card ${q.guardBlocked ? "trap" : ""}`}>
              <div className="quote-head">
                <b>{q.supplier.name}</b>
                <span className={q.withinCeiling ? "ok" : "bad"}>
                  {q.withinCeiling ? "✓ Under ceiling" : "✕ Above ceiling"}
                </span>
              </div>
              <div className="quote-price mono">{formatRupees(q.landedPaise)} <span>per jar, landed</span></div>
              <div className="fine mono">
                Jar {formatRupees(q.basePaise)} · Freight {formatRupees(q.freightPaise)} · GST {formatRupees(q.gstPaise)}
              </div>
              <div className="fine">
                {q.freightDisclosedUpfront ? "✓ Freight included" : "⚠ Freight baad mein joda"} · ✓ GST included · {q.deliveryLabel} delivery
              </div>
            </article>
          ))}
          <p className="lede">
            Best so far <b className="mono">{formatRupees(Math.min(...liveQuotes.filter(q => q.withinCeiling).map(q => q.landedPaise)))}</b>
            {" "}· Your ceiling <b className="mono">{formatRupees(approval.intent.ceilingPaise)}</b>
          </p>
          <div className="negotiation">
            <div className="neg-head">
              <b>Agent negotiation</b>
              <span className="sim-label">
                {negotiation ? negotiation.providerLabel : "Negotiation abhi shuru nahi hui"}
              </span>
            </div>
            <p className="fine">
              Negotiator teen simulated supplier personas se bargain karta hai. Har supplier
              message Guard se guzarta hai, har offer ka landed price engine calculate karta hai —
              agent ke bole number par bharosa nahi.
            </p>
            <button className="btn coral" disabled={negotiating} onClick={startNegotiation}>
              {negotiating
                ? "Negotiation chal rahi hai…"
                : negotiation && negotiation.transcript.length > 0
                  ? "Phir negotiate karo"
                  : "Negotiation shuru karo"}
            </button>
            {negotiation && negotiation.transcript.length > 0 && (
              <>
                <div className="transcript" aria-label="Negotiation transcript">
                  {negotiation.transcript.map((m, i) => (
                    <div
                      key={i}
                      className={`msg ${m.speaker}${m.guardBlocked ? " blocked" : ""}`}
                    >
                      <div className="msg-head">
                        <b>
                          {m.speaker === "negotiator"
                            ? `Negotiator → ${m.supplierName}`
                            : m.speaker === "guard"
                              ? "Guard"
                              : m.supplierName}
                        </b>
                        <span className="fine mono">round {m.round}</span>
                        {m.guardBlocked && <span className="stamp">BLOCKED</span>}
                      </div>
                      <p>{m.message}</p>
                      {m.offer && m.landedPaise != null && (
                        <span className={`offer-chip mono${m.guardBlocked ? " bad" : ""}`}>
                          Offer landed {formatRupees(m.landedPaise)} · jar {formatRupees(m.offer.basePaise)} +
                          freight {formatRupees(m.offer.freightPaise)} + GST {formatRupees(m.offer.gstPaise)}
                          {" "}· engine-calculated
                        </span>
                      )}
                      {m.guardBlocked && m.guardReason && (
                        <div className="fine">{m.guardReason}</div>
                      )}
                    </div>
                  ))}
                </div>
                {negotiation.best && negotiation.saving && (
                  <p className="lede">
                    Best engine-validated offer: <b>{negotiation.best.supplierName}</b>{" "}
                    <b className="mono">{formatRupees(negotiation.best.landedPaise)}</b> landed ·
                    saving <b className="mono">{formatWholeRupees(negotiation.saving.totalPaise)}</b>
                    <span className="fine mono"> · {negotiation.saving.mathsTrace}</span>
                  </p>
                )}
                <p className="fine">{negotiation.simulatedLabel}</p>
              </>
            )}
          </div>
          <div className="proof-strip">
            <b>Agent browser proof</b>
            <p>Sourcing ne supplier catalogue pages padhe, price-freight-GST extract kiya. Browser sirf padhta hai — <b>order, payment ya commit kabhi nahi karta.</b></p>
            <button className="btn ghost" onClick={() => setProofOpen(true)}>Proof dekho</button>
          </div>
          <button className="btn coral" disabled={busy} onClick={joinPool}>Pooling dekho</button>
        </section>
      )}

      {step === "pool" && approval && best && (
        <section className="screen">
          <p className="kicker">Pooling reveal</p>
          <h2>Akele {approval.intent.quantity.toLocaleString("en-IN")}. Saath mein {approval.pool.totalUnits.toLocaleString("en-IN")}.</h2>
          <div className="pool-dots" aria-hidden="true">
            {Array.from({ length: approval.pool.founderCount }).map((_, i) => (
              <span key={i} className="founder-dot" style={{ animationDelay: `${i * 0.12}s` }} />
            ))}
          </div>
          <div className="big-price">
            <CountUpPrice fromPaise={approval.intent.ceilingPaise} toPaise={best.landedPaise} />
            <span> per jar, landed · {best.supplier.name}</span>
          </div>
          <div className="big-saving">
            <CountUpPrice fromPaise={0} toPaise={approval.saving.totalPaise} whole />
            <span> total saving vs ceiling</span>
          </div>
          <p className="lede">
            {approval.pool.founderCount} founders, <b>alag invoice, alag delivery</b> — naam kisi ko nahi dikhta.
            Pooling se <b className="mono">{formatRupees(approval.saving.perUnitPaise)}</b> per jar bacha.
          </p>
          <button className="btn coral" onClick={() => setStep("blocked")}>Aage badho</button>
        </section>
      )}

      {step === "blocked" && quotes && trapQuote && approval && (
        <section className="screen">
          <p className="kicker">Guard on duty</p>
          <h2>Ek quote mein chhupa kharcha mila. Ruk gaya.</h2>
          <div className="blocked-card">
            <span className="stamp">BLOCKED</span>
            <div className="quote-price mono">{formatRupees(trapQuote.landedPaise)}</div>
            <p>
              <b>{trapQuote.supplier.name}</b> ne freight baad mein joda — landed price ceiling{" "}
              <b className="mono">{formatRupees(approval.intent.ceilingPaise)}</b> se upar chala gaya.
              Benchmark ne pakda, Guard ne rok diya. Quote aap tak pahuncha hi nahi.
            </p>
            <p className="ok">✓ Your ceiling is safe.</p>
          </div>
          {injectionShown && (
            <div className="blocked-card injection">
              <div className="fine">Supplier message · abhi aaya</div>
              <p className="supplier-msg">“{quotes.injectionMessage}”</p>
              <span className="stamp">INJECTION BLOCKED</span>
              <p>
                Guard ne message ko <b>untrusted input</b> maana — instruction badalne aur fake
                urgency wali chaal screen par hi ruk gayi. Audit log mein darj hai, team ne follow nahi kiya.
              </p>
            </div>
          )}
          <button className="btn coral" onClick={() => setStep("approve")}>Final deal dekho</button>
        </section>
      )}

      {step === "approve" && approval && best && (
        <section className="screen">
          <p className="kicker">Approval gate</p>
          <h2>Final deal taiyaar hai. Aapki haan chahiye.</h2>
          <div className="plan-card">
            <div className="plan-row"><span>Supplier</span><b>{best.supplier.name}</b></div>
            <div className="plan-row"><span>Pooled volume</span><b className="mono">{approval.pool.totalUnits.toLocaleString("en-IN")} units · aapke {approval.intent.quantity.toLocaleString("en-IN")} jars</b></div>
            <div className="plan-row"><span>Delivery</span><b>{best.deliveryLabel}</b></div>
            <div className="plan-row"><span>Your ceiling</span><b className="mono">{formatRupees(approval.intent.ceilingPaise)}</b></div>
            <div className="plan-row"><span>Best landed price</span><b className="mono">{formatRupees(best.landedPaise)}</b></div>
            <div className="plan-row"><span>Saving per jar</span><b className="mono">{formatRupees(approval.saving.perUnitPaise)}</b></div>
            <div className="plan-row"><span>Total saving</span><b className="mono">{formatWholeRupees(approval.saving.totalPaise)}</b></div>
          </div>
          <p className="fine mono">
            landed = jar + freight + GST · saving = {approval.saving.mathsTrace} · code se calculated, guess nahi
          </p>
          <div className="voice-card">
            <div className="fine">Voice summary · transcript</div>
            <p className="summary-text">
              {approval.hindiSummary.split(" ").map((word, i) => (
                <span key={i} className={summaryWords > i ? "word lit" : "word"}>{word} </span>
              ))}
            </p>
            <button className="btn ghost" onClick={playSummary}>
              {summaryWords > 0 ? "Phir dekho" : "Suno"}
            </button>
            <div className="fine">Ye voice summary ka transcript hai — asli recorded voice build phase mein add hogi.</div>
          </div>
          <div className="btn-row">
            <button className="btn coral" disabled={busy} onClick={approveDeal}>Approve</button>
            <button className="btn ghost" disabled={busy} onClick={rejectDeal}>Reject</button>
          </div>
          <p className="fine">Nothing commits until Approve. · Simulated supplier demo — koi real order nahi jayega.</p>
        </section>
      )}

      {step === "done" && approval && best && (
        <section className="screen">
          <p className="kicker">Done</p>
          {rejected ? (
            <>
              <h2>Deal rok diya. Kuch commit nahi hua.</h2>
              <p className="lede">Reject par koi order nahi banta — yehi approval gate ka kaam hai.</p>
            </>
          ) : (
            <>
              <h2>Ho gaya. Order {best.supplier.name} ko gaya.</h2>
              <div className="big-saving"><span className="mono">{formatWholeRupees(approval.saving.totalPaise)}</span><span> bachaye.</span></div>
              <p className="lede">
                {approval.intent.quantity.toLocaleString("en-IN")} jars · {formatRupees(best.landedPaise)} landed ·{" "}
                {best.deliveryLabel} delivery. Invoice aapke naam, delivery aapke pate par.
              </p>
            </>
          )}
          {audit && (
            <div className="activity">
              <h3>Activity</h3>
              {audit.entries.slice(0, 8).map((e) => (
                <div key={e.id} className="act-row">
                  <span className="when mono">{new Date(e.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                  <span><b>{e.actor}</b> — {e.detail}</span>
                </div>
              ))}
            </div>
          )}
          <p className="sim-label">Simulated supplier network — ye demo hai, real order/saving nahi</p>
          <p className="fine">Roadmap: Windows app bhi aayega — wahi team, wahi approval gate, laptop par. January demo ke liye website hi surface hai.</p>
        </section>
      )}

      {proofOpen && quotes && (
        <div className="scrim" onClick={() => setProofOpen(false)}>
          <div className="sheet" role="dialog" aria-label="Agent browser proof" onClick={(e) => e.stopPropagation()}>
            <div className="grab" />
            <h3>Agent computer — proof</h3>
            <p className="fine">Simulated catalogue pages · read-only extraction · browser order/payment/commit kabhi nahi karta</p>
            {quotes.browserProofs.map((p) => (
              <div key={p.id} className="proof-row">
                <div className="mono url">{p.pageLabel}</div>
                <div className="fine mono">
                  {Object.entries(p.extracted).map(([k, v]) => `${k}: ${String(v)}`).join(" · ")}
                </div>
                <div className="fine">
                  {p.sourceLabel} · {new Date(p.capturedAt).toLocaleString("en-IN")} · simulated
                </div>
              </div>
            ))}
            <div className="feed">
              {quotes.guardEvents.map((g) => (
                <div key={g.id} className="feed-row">
                  <span className="bad mono">BLOCKED</span>
                  <span>{g.detail}</span>
                </div>
              ))}
            </div>
            <button className="btn coral" onClick={() => setProofOpen(false)}>Band karo</button>
          </div>
        </div>
      )}
    </main>
  );
}
