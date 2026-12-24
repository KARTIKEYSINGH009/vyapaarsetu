"use client";

/**
 * The Crossing. Thesis: VyapaarSetu means bridge, so the page is the
 * bridge. One example order (1,000 jars, ₹15.00 ceiling) crosses a river
 * from the founder's bank to the factories as you scroll. Sourcing and
 * Negotiator bring quotes, Guard drops the hidden-freight trap, Pooling
 * brings four founders onto the bridge, Benchmark checks the price, and
 * nothing crosses without Approve. The far bank is the portal door.
 * Allowed patterns: one sticky scroll scene, paper quote tickets, a
 * price readout, clay agents with names and jobs. No feature cards, no
 * numbered eyebrows, no fake stats, no FAQ furniture, no gradient text.
 */
import { useEffect, useRef, useState } from "react";
import AgentAvatar, { AGENTS } from "./AgentAvatar";

const STAGES = [
  {
    title: "Small order. Big-company price.",
    body: "You need 1,000 food-grade jars and cannot pay more than ₹15.00 a jar. Alone, that is a small order, and small orders overpay. Your six agents walk with you.",
    price: "₹15.00",
    priceNote: "your ceiling, per jar",
  },
  {
    title: "Quotes come to you.",
    body: "Sourcing finds suppliers. Negotiator bargains. One quote lands at ₹14.45 a jar and looks like a win.",
    price: "₹14.45",
    priceNote: "quoted, before freight",
  },
  {
    title: "Guard reads the fine print.",
    body: "Freight was hidden. The true landed cost is ₹15.40, above your ceiling. Guard blocks it. It never reaches you as a recommendation.",
    price: "₹15.40",
    priceNote: "true landed cost. Blocked.",
  },
  {
    title: "Four founders join your crossing.",
    body: "Pooling combines five small orders into 5,000 units. Together you reach the bulk price none of you could get alone. Separate invoices, separate deliveries, nobody sees your pricing.",
    price: "₹13.90",
    priceNote: "pooled price, per jar",
  },
  {
    title: "Nothing crosses without your Approve.",
    body: "Benchmark confirms the price is fair. You see base, freight and GST in full, and the exact saving: ₹1.10 a jar, ₹1,100 on your order. Then you decide.",
    price: "₹1,100",
    priceNote: "saved on 1,000 jars",
  },
];

export default function PublicSite() {
  const [stage, setStage] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setStage(Number((e.target as HTMLElement).dataset.stage));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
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
          <a className="btn coral crossing-cta" href="/signup">Create workspace</a>
        </nav>
      </header>

      <div className="crossing-scene">
        <div className="crossing-copy" aria-live="polite">
          <h1 key={s.title}>{s.title}</h1>
          <p>{s.body}</p>
          {stage === 0 && (
            <div className="crossing-actions">
              <a className="btn coral" href="/signup">Meet your agents</a>
              <a className="btn" href="/login">Sign in to your portal</a>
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

        <div className="crossing-stage" data-stage={stage}>
          <div className="crossing-price" aria-live="polite">
            <span key={s.price} className="crossing-price-value">{s.price}</span>
            <span className="crossing-price-note">{s.priceNote}</span>
          </div>

          <div className="crossing-ticket" data-stage={stage}>
            {stage <= 1 && (
              <>
                <strong>Shree Packaging</strong>
                <span>₹14.45 / jar</span>
                <small>freight: not mentioned</small>
              </>
            )}
            {stage === 2 && (
              <>
                <strong>Shree Packaging</strong>
                <span className="struck">₹14.45</span>
                <small>landed ₹15.40 · hidden freight</small>
                <em className="crossing-stamp">Blocked by Guard</em>
              </>
            )}
            {stage >= 3 && (
              <>
                <strong>PackPro, pooled</strong>
                <span>₹13.90 / jar landed</span>
                <small>5 founders · 5,000 units · freight and GST included</small>
              </>
            )}
          </div>

          <div className="crossing-river" aria-hidden="true">
            <div className="crossing-bank left">You<br /><small>1,000 jars</small></div>
            <div className="crossing-bank right">Factories</div>
            <div className="crossing-deck">
              {Array.from({ length: 14 }).map((_, i) => (
                <span
                  key={i}
                  className={i / 13 <= progress ? "plank laid" : "plank"}
                  style={{ transitionDelay: `${i * 45}ms` }}
                />
              ))}
            </div>
            <div
              className="crossing-team"
              style={{ transform: `translateX(${progress * 58}%)` }}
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
            {stage >= 3 && (
              <div className="crossing-founders">
                <span /><span /><span /><span />
                <small>4 founders join</small>
              </div>
            )}
          </div>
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

      <footer className="crossing-end">
        <p className="crossing-pricing">
          Pricing is simple: a subscription for your agent team, plus a
          1.5–3% success fee only on orders where we demonstrably save you
          money. Launch pricing, confirmed with you before any charge.
        </p>
        <p>
          Suppliers are simulated today and labelled as such everywhere.
          The maths, guards, approval gate and audit trail are real.
          Hindi arrives later; the product speaks English for now.
        </p>
        <div className="crossing-actions">
          <a className="btn coral" href="/signup">Create workspace</a>
          <a className="btn" href="/login">Sign in</a>
        </div>
        <p className="fine">VyapaarSetu · your procurement team, on your side of the river.</p>
      </footer>
    </main>
  );
}
