"use client";

/**
 * The Crossing, flowing edition. Kartikey killed the pinned scroll-story:
 * no sticky scene, no scroll-jacking, no overlapping layers. This is a
 * normal page. Every element has its own space; the bridge is a static
 * composition, the deal story is told in flowing chapters, and the only
 * motion is a gentle fade-in that never moves anything over anything else.
 */
import { useEffect, useRef } from "react";
import AgentAvatar, { AGENTS } from "./AgentAvatar";

function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { el.classList.add("in"); io.disconnect(); }
      }),
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${className}`}>{children}</div>;
}

export default function PublicSite() {
  return (
    <main className="flow">
      <header className="flow-top">
        <a className="wordmark" href="/">
          VyapaarSetu<span className="coral-dot" aria-hidden="true" />
        </a>
        <nav className="flow-nav" aria-label="Portal">
          <a href="/demo">Example demo</a>
          <a href="/login">Sign in</a>
          <a className="btn coral flow-cta" href="/signup">Create workspace</a>
        </nav>
      </header>

      {/* Hero */}
      <section className="flow-hero">
        <div className="flow-hero-copy">
          <h1>Small order. Big-company price.</h1>
          <p className="flow-lede">
            You need 1,000 food-grade jars. Alone, that is a small order,
            and small orders overpay. VyapaarSetu gives you six AI agents
            who source, negotiate, pool your order with other founders,
            block hidden costs, and wait for your Approve.
          </p>
          <div className="flow-actions">
            <a className="btn coral" href="/signup">Meet your agents</a>
            <a className="btn" href="/demo">Watch the example</a>
          </div>
          <p className="flow-example">Example order · simulated supplier network</p>
        </div>
        <div className="flow-price-card">
          <span className="flow-price-note">your ceiling, per jar</span>
          <span className="flow-price-value">₹15.00</span>
          <span className="flow-price-sub">1,000 jars · you will not pay more than this</span>
        </div>
      </section>

      {/* The bridge, as one static composition */}
      <Reveal>
        <section className="bridge" aria-label="Your agents crossing to the factories">
          <div className="bridge-banks">
            <span><strong>You</strong><small>1,000 jars</small></span>
            <span className="bridge-arrow" aria-hidden="true">→</span>
            <span><strong>Factories</strong><small>bulk pricing</small></span>
          </div>
          <div className="bridge-team">
            {AGENTS.map((a, i) => (
              <AgentAvatar key={a.name} agent={a} size={92} delay={i * 0.35} state="idle" />
            ))}
          </div>
          <div className="bridge-deck" aria-hidden="true">
            {Array.from({ length: 14 }).map((_, i) => <span key={i} />)}
          </div>
          <p className="bridge-caption">
            Lead orchestrates. Sourcing finds suppliers. Negotiator bargains
            hard. Pooling joins founders. Benchmark checks prices. Guard
            keeps you safe.
          </p>
        </section>
      </Reveal>

      {/* The deal, chapter by chapter */}
      <section className="flow-chapter">
        <Reveal>
          <h2>Quotes come to you.</h2>
          <p>
            Sourcing finds suppliers and Negotiator bargains with them in
            parallel. One quote lands and looks like a win.
          </p>
        </Reveal>
        <Reveal>
          <div className="ticket">
            <div>
              <strong>Shree Packaging</strong>
              <small>freight: not mentioned</small>
            </div>
            <span className="ticket-price">₹14.45</span>
          </div>
        </Reveal>
      </section>

      <section className="flow-chapter">
        <Reveal>
          <h2>Guard reads the fine print.</h2>
          <p>
            Freight was hidden. The true landed cost is ₹15.40 a jar,
            above your ceiling. Guard blocks the quote before it can ever
            reach you as a recommendation.
          </p>
        </Reveal>
        <Reveal>
          <div className="ticket blocked">
            <div>
              <strong>Shree Packaging</strong>
              <small>hidden freight added at the end</small>
              <em className="ticket-stamp">Blocked by Guard</em>
            </div>
            <span className="ticket-price struck">₹15.40</span>
          </div>
        </Reveal>
      </section>

      <section className="flow-chapter">
        <Reveal>
          <h2>Four founders join your crossing.</h2>
          <p>
            Pooling combines five small orders into 5,000 units, reaching
            the bulk price none of you could get alone. Separate invoices,
            separate deliveries, and nobody sees your pricing.
          </p>
        </Reveal>
        <Reveal>
          <div className="founders" aria-label="Five founders pooling">
            <span /><span /><span /><span /><span className="you" />
            <small>5 founders · 5,000 units · you are the coral one</small>
          </div>
          <div className="ticket pooled">
            <div>
              <strong>PackPro, pooled</strong>
              <small>freight and GST included, nothing hidden</small>
            </div>
            <span className="ticket-price">₹13.90</span>
          </div>
        </Reveal>
      </section>

      <section className="flow-chapter flow-final">
        <Reveal>
          <h2>Nothing crosses without your Approve.</h2>
          <p>
            Benchmark confirms the price is fair. You see base, freight
            and GST in full, and the exact saving: ₹1.10 a jar, ₹1,100
            on your order. Then you decide. Nothing is ordered, paid for,
            or committed before that.
          </p>
          <div className="flow-saving">
            <span className="flow-price-note">saved on 1,000 jars</span>
            <span className="flow-price-value">₹1,100</span>
          </div>
          <div className="flow-actions flow-actions-center">
            <a className="btn coral" href="/signup">Start your crossing</a>
            <a className="btn" href="/login">Sign in to your portal</a>
          </div>
        </Reveal>
      </section>

      <footer className="flow-end">
        <h2>Pricing, plainly.</h2>
        <p className="flow-pricing">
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
