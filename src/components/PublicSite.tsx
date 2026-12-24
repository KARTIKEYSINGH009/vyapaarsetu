"use client";

/**
 * The Crossing. Thesis: VyapaarSetu means bridge, so the page is the
 * bridge. One example order (1,000 jars, ₹15.00 ceiling) crosses a river
 * from the founder's bank to the factories as you scroll. Guard drops the
 * hidden-freight trap, Pooling brings four founders onto the bridge, and
 * nothing crosses without Approve. The far bank is the portal door.
 *
 * Layout contract (learned the hard way): the sticky scene lives inside
 * a bounded .crossing-flow wrapper so it unpins and scrolls away before
 * the footer; the price readout is in normal flow, never absolutely
 * positioned over the scene; the ticket lives inside the river panel and
 * only appears once a quote exists.
 */
import { useEffect, useRef, useState } from "react";
import AgentAvatar, { AGENTS } from "./AgentAvatar";

const STAGES = [
  {
    title: "Small order. Big-company price.",
    body: "You need 1,000 food-grade jars. Alone, that is a small order, and small orders overpay. Your six agents walk with you.",
    priceNote: "your ceiling, per jar",
    price: "₹15.00",
  },
  {
    title: "Quotes come to you.",
    body: "Sourcing finds suppliers. Negotiator bargains hard. One quote lands and looks like a win.",
    priceNote: "quoted, before freight",
    price: "₹14.45",
  },
  {
    title: "Guard reads the fine print.",
    body: "Freight was hidden, so the true landed cost sits above your ceiling. Guard blocks it before it can reach you as a recommendation.",
    priceNote: "true landed cost. Blocked.",
    price: "₹15.40",
  },
  {
    title: "Four founders join your crossing.",
    body: "Pooling combines five small orders into 5,000 units, reaching the bulk price none of you could get alone. Separate invoices, separate deliveries, nobody sees your pricing.",
    priceNote: "pooled price, per jar, landed",
    price: "₹13.90",
  },
  {
    title: "Nothing crosses without your Approve.",
    body: "Benchmark confirms the price is fair. You see base, freight and GST in full, and the exact saving on your order. Then you decide.",
    priceNote: "saved on 1,000 jars",
    price: "₹1,100",
  },
];

export default function PublicSite() {
  const [stage, setStage] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        // Pick the trigger whose centre is closest to the viewport centre
        // so stages advance and reverse cleanly in both scroll directions.
        let best: IntersectionObserverEntry | null = null;
        let bestDist = Infinity;
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const r = e.boundingClientRect;
          const dist = Math.abs(r.top + r.height / 2 - window.innerHeight / 2);
          if (dist < bestDist) { bestDist = dist; best = e; }
        }
        if (best) setStage(Number((best.target as HTMLElement).dataset.stage));
      },
      { rootMargin: "-38% 0px -38% 0px" },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  const s = STAGES[stage];
  const progress = stage / (STAGES.length - 1);

  return (
    <main className="crossing">
      <header className="crossing-top">
        <a className="wordmark" href="/">
          VyapaarSetu<span className="coral-dot" aria-hidden="true" />
        </a>
        <nav className="crossing-nav" aria-label="Portal">
          <a href="/demo">Example demo</a>
          <a href="/login">Sign in</a>
        </nav>
      </header>

      <div className="crossing-flow">
        <div className="crossing-scene">
          <div className="crossing-copy">
            <div className="crossing-copy-main" aria-live="polite">
              <h1 key={s.title}>{s.title}</h1>
              <p key={s.body} className="crossing-body">{s.body}</p>
              {stage === 0 && (
                <div className="crossing-actions">
                  <a className="btn coral" href="/signup">Create workspace</a>
                  <a className="btn" href="/demo">Watch the example</a>
                </div>
              )}
              {stage === STAGES.length - 1 && (
                <div className="crossing-actions">
                  <a className="btn coral" href="/signup">Start your crossing</a>
                  <a className="btn" href="/demo">Watch the example</a>
                </div>
              )}
              <p className="crossing-example">Example order · simulated supplier network</p>
            </div>

            <div className="crossing-price" aria-live="polite">
              <span className="crossing-price-note">{s.priceNote}</span>
              <span key={s.price} className="crossing-price-value">{s.price}</span>
              <span className="crossing-progress" aria-hidden="true">
                {STAGES.map((_, i) => (
                  <i key={i} className={i <= stage ? "on" : ""} />
                ))}
              </span>
              <span className="crossing-step">Step {stage + 1} of {STAGES.length}</span>
            </div>
          </div>

          <div className="crossing-river" data-stage={stage}>
            <div className="crossing-bank left">
              <strong>You</strong>
              <small>1,000 jars</small>
            </div>
            <div className="crossing-bank right">
              <strong>Factories</strong>
              <small>bulk pricing</small>
            </div>

            <div
              className={`crossing-ticket${stage === 0 ? " hidden" : ""}`}
              data-stage={stage}
              aria-hidden={stage === 0}
            >
              {stage <= 2 ? (
                <>
                  <strong>Shree Packaging</strong>
                  <span>{stage === 2 ? "Quote blocked" : "Quote received"}</span>
                  <small>
                    {stage === 2
                      ? "hidden freight added at the end"
                      : "freight: not mentioned"}
                  </small>
                  {stage === 2 && <em className="crossing-stamp">Blocked by Guard</em>}
                </>
              ) : (
                <>
                  <strong>PackPro, pooled</strong>
                  <span>Pooled quote</span>
                  <small>5 founders · 5,000 units · freight and GST included</small>
                </>
              )}
            </div>

            <div
              className="crossing-team"
              style={{ transform: `translateX(${progress * 62}%)` }}
            >
              {AGENTS.map((a, i) => (
                <AgentAvatar
                  key={a.name}
                  agent={a}
                  size={76}
                  delay={i * 0.35}
                  state={
                    stage === 2 && a.shape === "guard"
                      ? "blocked"
                      : stage === STAGES.length - 1
                        ? "done"
                        : stage > 0
                          ? "working"
                          : "idle"
                  }
                />
              ))}
            </div>

            <div className="crossing-deck" aria-hidden="true">
              {Array.from({ length: 14 }).map((_, i) => (
                <span
                  key={i}
                  className={i / 13 <= progress ? "plank laid" : "plank"}
                  style={{ transitionDelay: `${i * 40}ms` }}
                />
              ))}
            </div>

            {stage >= 3 && (
              <div className="crossing-founders">
                <span /><span /><span /><span />
                <small>4 founders join Pooling</small>
              </div>
            )}
          </div>
        </div>

        <div className="crossing-scroll" aria-hidden="true">
          {STAGES.map((_, i) => (
            <section
              key={i}
              data-stage={i}
              ref={(el) => { refs.current[i] = el; }}
            />
          ))}
        </div>
      </div>

      <footer className="crossing-end">
        <h2>Pricing, plainly.</h2>
        <p className="crossing-pricing">
          A subscription for your agent team, plus a 1.5–3% success fee
          only on orders where we demonstrably save you money. Launch
          pricing, confirmed with you before any charge.
        </p>
        <p>
          Suppliers are simulated today and labelled as such everywhere.
          The maths, guards, approval gate and audit trail are real.
          Hindi arrives later; the product speaks English for now.
        </p>
        <p className="fine">
          VyapaarSetu · your procurement team, on your side of the river.
        </p>
      </footer>
    </main>
  );
}
