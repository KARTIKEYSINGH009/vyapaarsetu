"use client";

import AgentAvatar, { AGENTS } from "./AgentAvatar";

/**
 * Public website: shows how VyapaarSetu works and routes founders into
 * their personal agent portal (/app) through sign-in. Every number here
 * is a labelled example from the simulated supplier network — the real
 * work happens inside the portal after sign-in.
 */

const AGENT_DETAIL: Record<string, string> = {
  Lead: "Reads your requirement, splits it into tasks, and keeps the other five agents on one plan. It reports back to you, not to suppliers.",
  Sourcing: "Finds suppliers for your item and city, reads their catalogue pages, and extracts price, freight and GST with proof you can inspect.",
  Negotiator: "Bargains with each supplier in parallel, pushing for a lower landed price. It can talk; it can never commit your money.",
  Pooling: "Joins your order with nearby founders buying the same item, so a small order reaches bulk pricing. Separate invoices, separate deliveries.",
  Benchmark: "Checks every quote against market prices and your ceiling, and flags freight or charges that appear late.",
  Guard: "Screens supplier messages for manipulation, blocks hidden-freight traps, and holds every deal at the approval gate until you say yes.",
};

const STEPS = [
  {
    title: "Send your requirement",
    body: "Tell your agents what you need, how many, your landed-price ceiling and your deadline. They confirm the plan before contacting anyone.",
  },
  {
    title: "Agents source and negotiate",
    body: "Sourcing finds suppliers, Negotiator bargains with them in parallel, and Benchmark checks every landed price against your ceiling.",
  },
  {
    title: "Pool and guard checks",
    body: "Pooling joins nearby founders to unlock bulk pricing. Guard blocks hidden freight and manipulative supplier messages before they reach you.",
  },
  {
    title: "You approve. Only then it commits.",
    body: "You see the final deal with exact maths — jar plus freight plus GST. Approve or reject. Nothing commits without your Approve.",
  },
];

const FAQS = [
  {
    q: "Is this a marketplace?",
    a: "No. VyapaarSetu is your procurement team. Suppliers quote, your agents negotiate and verify, and you approve. The invoice and delivery stay between you and the supplier.",
  },
  {
    q: "Can the agents spend my money?",
    a: "No. Agents can source, negotiate and recommend. Every deal stops at the approval gate, and rejecting creates no order at all.",
  },
  {
    q: "What does pooling reveal about my business?",
    a: "Nothing identifiable. Founders in a pool get separate invoices and separate deliveries, and never see each other's names or pricing.",
  },
  {
    q: "Are the suppliers real today?",
    a: "The supplier network is currently simulated and labelled as such everywhere. Real factory onboarding is in progress, one packaging item and one freight corridor first.",
  },
];

export default function PublicSite() {
  return (
    <main className="site">
      <header className="site-nav">
        <a href="/" className="wordmark" style={{ textDecoration: "none", color: "inherit" }}>
          VyapaarSetu<span className="coral-dot" />
        </a>
        <nav className="site-links" aria-label="Website">
          <a href="#how">How it works</a>
          <a href="#agents">Agents</a>
          <a href="#pooling">Pooling</a>
          <a href="#safety">Safety</a>
          <a href="#pricing">Pricing</a>
        </nav>
        <nav className="auth-links" aria-label="Account">
          <a href="/login">Sign in</a>
          <a href="/signup" className="auth-cta">Create workspace</a>
        </nav>
      </header>

      <section className="site-hero">
        <div className="site-hero-copy">
          <p className="kicker">Your personal procurement agents</p>
          <h1>Stop overpaying for small orders.</h1>
          <p className="lede">
            Six AI agents source, negotiate, pool and guard-check supplier quotes
            for your business — then wait for your Approve. Sign in to meet your team.
          </p>
          <div className="site-cta-row">
            <a href="/signup" className="btn coral pill-btn site-cta">Create workspace</a>
            <a href="#how" className="btn oat pill-btn site-cta">Watch how it works</a>
          </div>
          <p className="fine">
            Already have a workspace? <a href="/app" className="subtle-link">Open your agent portal</a>
            {" "}· <a href="/demo" className="subtle-link">See the example demo</a>
          </p>
          <div className="story-agents site-hero-agents" aria-label="Six AI agents">
            {AGENTS.map((agent, i) => (
              <AgentAvatar key={agent.name} agent={agent} state="idle" size={92} delay={-i * 0.6} />
            ))}
          </div>
        </div>

        <div className="story-card site-story" aria-label="Example saving">
          <div className="story-meta mono" style={{ marginTop: 14 }}>
            Example · simulated supplier network
          </div>
          <div className="story-hairline" />
          <div className="story-row trap-row">
            <span className="story-label">
              Shree Packaging <span className="blocked-word">Blocked</span>
              <span className="story-sub">hidden freight, caught by Guard</span>
            </span>
            <span className="story-price mono struck">₹15.40</span>
          </div>
          <div className="story-row">
            <span className="story-label">
              PackPro pooled
              <span className="story-sub">5 founders · 5,000 units</span>
            </span>
            <span className="story-price mono">₹13.90</span>
          </div>
          <div className="story-row save-row">
            <span className="story-label">You save</span>
            <span className="story-price saved mono">₹1,100</span>
          </div>
          <div className="story-meta mono">1,000 jars · ₹15.00 ceiling</div>
          <div className="fine story-source">
            Example numbers from the simulated network. Your portal calculates
            real quotes with the same deterministic engine.
          </div>
        </div>
      </section>

      <section id="how" className="site-section">
        <p className="kicker">How it works</p>
        <h2>From requirement to approved deal, in four steps.</h2>
        <div className="site-grid site-grid-4">
          {STEPS.map((step, i) => (
            <article key={step.title} className="site-card">
              <div className="site-step-num mono">{i + 1}</div>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </article>
          ))}
        </div>
        <p className="fine">
          Want to see it move? <a href="/demo" className="subtle-link">Run the example demo</a> —
          clearly separated from your portal, with simulated suppliers.
        </p>
      </section>

      <section id="agents" className="site-section">
        <p className="kicker">Meet your agents</p>
        <h2>Six specialists. One team, working only for you.</h2>
        <div className="site-grid site-grid-3">
          {AGENTS.map((agent, i) => (
            <article key={agent.name} className="site-card site-agent-card">
              <AgentAvatar agent={agent} state="idle" size={96} delay={-i * 0.6} />
              <p>{AGENT_DETAIL[agent.name]}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="pooling" className="site-section site-split">
        <div>
          <p className="kicker">Pooling</p>
          <h2>Alone 1,000. Together 5,000.</h2>
          <p className="lede">
            Bulk pricing usually starts far above a micro-founder's order. Pooling
            joins five founders buying the same item into one 5,000-unit negotiation,
            so each founder gets the pooled price on their own 1,000 units.
          </p>
          <p>
            Separate invoices. Separate deliveries. Nobody sees another founder's
            name or pricing. In the example above, pooling is what moves the landed
            price from the ₹15.00 ceiling to ₹13.90 — a ₹1,100 saving on 1,000 jars.
          </p>
        </div>
        <div className="site-card site-pool-card">
          <div className="pool-dots" aria-hidden="true">
            {Array.from({ length: 5 }).map((_, i) => (
              <span key={i} className="founder-dot" style={{ animationDelay: `${i * 0.12}s` }} />
            ))}
          </div>
          <div className="plan-row"><span>Your order</span><b className="mono">1,000 jars</b></div>
          <div className="plan-row"><span>Pooled volume</span><b className="mono">5,000 units · 5 founders</b></div>
          <div className="plan-row"><span>Your ceiling</span><b className="mono">₹15.00 landed</b></div>
          <div className="plan-row"><span>Pooled price</span><b className="mono">₹13.90 landed</b></div>
          <div className="plan-row"><span>Your saving</span><b className="mono">₹1,100</b></div>
          <p className="fine">Example · simulated supplier network</p>
        </div>
      </section>

      <section id="safety" className="site-section">
        <p className="kicker">Safety</p>
        <h2>Built to stop bad deals, not just find cheap ones.</h2>
        <div className="site-grid site-grid-4">
          <article className="site-card">
            <h3>Hidden-freight blocking</h3>
            <p>Every quote is recalculated as landed price — item plus freight plus GST — by deterministic code. A cheap headline price with freight added later gets blocked, like the ₹15.40 example.</p>
          </article>
          <article className="site-card">
            <h3>Injection screening</h3>
            <p>Supplier messages are untrusted input. Guard screens them for instruction-changing tricks and fake urgency before any agent acts on them.</p>
          </article>
          <article className="site-card">
            <h3>Approval gate</h3>
            <p>Agents negotiate; only you commit. Every deal waits for your Approve, and rejecting creates no order.</p>
          </article>
          <article className="site-card">
            <h3>Audit trail</h3>
            <p>Quotes, guard blocks, approvals and rejections are recorded in an append-only audit log you can inspect in your portal.</p>
          </article>
        </div>
      </section>

      <section id="pricing" className="site-section">
        <p className="kicker">Pricing</p>
        <h2>Pay for the team, and for verified savings.</h2>
        <div className="site-grid site-grid-2">
          <article className="site-card site-price-card">
            <h3>Founder subscription</h3>
            <div className="site-price mono">₹499–₹999<span> / month</span></div>
            <p>Your six agents, workspace, quote verification, pooling access and audit trail.</p>
          </article>
          <article className="site-card site-price-card">
            <h3>Success fee</h3>
            <div className="site-price mono">1.5–3%<span> of order value</span></div>
            <p>Charged only on deals you approve, against savings the engine can prove.</p>
          </article>
        </div>
        <p className="fine">Launch pricing, to confirm before billing begins. No card is charged today.</p>
      </section>

      <section className="site-section">
        <p className="kicker">Questions</p>
        <h2>Straight answers.</h2>
        <div className="site-faq">
          {FAQS.map((faq) => (
            <article key={faq.q} className="site-card">
              <h3>{faq.q}</h3>
              <p>{faq.a}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="site-final">
        <div className="story-agents site-hero-agents" aria-label="Six AI agents">
          {AGENTS.map((agent, i) => (
            <AgentAvatar key={agent.name} agent={agent} state="idle" size={80} delay={-i * 0.6} />
          ))}
        </div>
        <h2>Your agents are waiting in your portal.</h2>
        <p className="lede">Create a workspace, sign in, and send your first requirement.</p>
        <div className="site-cta-row site-cta-center">
          <a href="/signup" className="btn coral pill-btn site-cta">Create workspace</a>
          <a href="/login" className="btn oat pill-btn site-cta">Sign in to your portal</a>
        </div>
      </section>

      <footer className="site-footer">
        <div className="wordmark" style={{ fontSize: 22 }}>
          VyapaarSetu<span className="coral-dot" />
        </div>
        <nav className="site-links" aria-label="Footer">
          <a href="#how">How it works</a>
          <a href="#agents">Agents</a>
          <a href="#pooling">Pooling</a>
          <a href="#safety">Safety</a>
          <a href="#pricing">Pricing</a>
          <a href="/demo">Example demo</a>
          <a href="/app">Agent portal</a>
        </nav>
        <p className="fine">
          Simulated supplier network today, labelled everywhere it appears.
          Nothing commits without your Approve.
        </p>
      </footer>
    </main>
  );
}
