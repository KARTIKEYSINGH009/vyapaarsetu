"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AgentAvatar, { AGENTS, type AgentState } from "./AgentAvatar";
import VyapaarSetuApp from "./VyapaarSetuApp";
import { formatRupees, formatWholeRupees } from "../lib/money";

/**
 * Personal agent portal (/app): the signed-in founder's own workspace,
 * their six agents, current deal summary, audit activity, and the live
 * requirement flow. Unauthenticated visitors are sent to sign-in.
 */

interface MePayload {
  authenticated: boolean;
  user: { email: string; fullName?: string; emailVerified?: boolean };
  activeWorkspace: { id: string; name: string; slug: string; role: string } | null;
  workspaces: Array<{ id: string; name: string; slug: string; role: string }>;
  permissions: string[];
}
interface ApprovalPayload {
  simulated: boolean; simulatedLabel: string;
  intent: { quantity: number; ceilingPaise: number; deadlineLabel: string; status: string };
  pool: { founderCount: number; totalUnits: number };
  best: { supplier: { name: string }; landedPaise: number; deliveryLabel: string };
  saving: { totalPaise: number; mathsTrace: string };
}
interface AuditPayload {
  simulated: boolean;
  entries: Array<{ id: string; event: string; actor: string; detail: string; createdAt: string }>;
}

const PORTAL_STATES: AgentState[] = ["waiting", "idle", "idle", "idle", "idle", "waiting"];
const PORTAL_STATUS = [
  "Ready for your requirement",
  "Watching supplier catalogues",
  "Ready to bargain",
  "Watching for pool matches",
  "Checking market prices",
  "On duty — approval gate held",
];

export default function AgentPortal() {
  const router = useRouter();
  const [me, setMe] = useState<MePayload | null>(null);
  const [approval, setApproval] = useState<ApprovalPayload | null>(null);
  const [audit, setAudit] = useState<AuditPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const load = useCallback(async () => {
    const meRes = await fetch("/api/auth/me", { cache: "no-store" });
    if (meRes.status === 401) {
      router.replace("/login?next=/app");
      return;
    }
    if (!meRes.ok) throw new Error("Your workspace could not be loaded.");
    setMe((await meRes.json()) as MePayload);

    const [approvalRes, auditRes] = await Promise.all([
      fetch("/api/approval", { cache: "no-store" }),
      fetch("/api/audit", { cache: "no-store" }),
    ]);
    if (approvalRes.ok) setApproval((await approvalRes.json()) as ApprovalPayload);
    if (auditRes.ok) setAudit((await auditRes.json()) as AuditPayload);
  }, [router]);

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Portal could not load."));
  }, [load]);

  const signOut = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    } finally {
      router.replace("/");
      router.refresh();
    }
  };

  if (!me && !error) {
    return (
      <main className="site">
        <p className="card-sub" style={{ padding: "64px 0", textAlign: "center" }}>
          Opening your agent portal…
        </p>
      </main>
    );
  }

  const workspace = me?.activeWorkspace;

  return (
    <main className="site portal">
      <header className="site-nav">
        <a href="/" className="wordmark" style={{ textDecoration: "none", color: "inherit" }}>
          VyapaarSetu<span className="coral-dot" />
        </a>
        <nav className="site-links" aria-label="Portal">
          <a href="#your-agents">Your agents</a>
          <a href="#new-requirement">New requirement</a>
          <a href="#activity">Activity</a>
          <a href="/settings/team">Team &amp; settings</a>
        </nav>
        <nav className="auth-links" aria-label="Account">
          <span className="sim-pill">Simulated suppliers</span>
          <button type="button" className="portal-signout" disabled={signingOut} onClick={signOut}>
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </nav>
      </header>

      {error && <div className="error-card" role="alert">{error}</div>}

      <section className="portal-head">
        <p className="kicker">Your agent portal</p>
        <h1>{workspace ? workspace.name : "Your workspace"}</h1>
        <p className="lede">
          Signed in as {me?.user.email}
          {workspace ? <> · {workspace.role} of this workspace</> : null}.
          These six agents work only for your business.
        </p>
        {me && !me.user.emailVerified && (
          <p className="fine">
            Email verification is pending — email delivery is not connected yet,
            so no verification email has been sent. Your portal works now;
            verification will be required before accepting team invitations.
          </p>
        )}
      </section>

      <section id="your-agents" className="site-section portal-section">
        <h2>Your agents</h2>
        <div className="site-grid site-grid-3">
          {AGENTS.map((agent, i) => (
            <article key={agent.name} className="site-card site-agent-card">
              <AgentAvatar agent={agent} state={PORTAL_STATES[i]} size={96} delay={-i * 0.6} />
              <p className="portal-agent-status">{PORTAL_STATUS[i]}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="site-section portal-section">
        <h2>Current deal summary</h2>
        {approval ? (
          <>
            <div className="site-grid site-grid-4">
              <article className="site-card">
                <div className="fine">Best landed price</div>
                <div className="site-price mono">{formatRupees(approval.best.landedPaise)}</div>
                <p>{approval.best.supplier.name} · {approval.best.deliveryLabel} delivery</p>
              </article>
              <article className="site-card">
                <div className="fine">Your ceiling</div>
                <div className="site-price mono">{formatRupees(approval.intent.ceilingPaise)}</div>
                <p>{approval.intent.quantity.toLocaleString("en-IN")} jars · by {approval.intent.deadlineLabel}</p>
              </article>
              <article className="site-card">
                <div className="fine">Pool</div>
                <div className="site-price mono">{approval.pool.totalUnits.toLocaleString("en-IN")}</div>
                <p>{approval.pool.founderCount} founders pooled</p>
              </article>
              <article className="site-card">
                <div className="fine">Saving vs ceiling</div>
                <div className="site-price mono">{formatWholeRupees(approval.saving.totalPaise)}</div>
                <p className="mono" style={{ fontSize: 12.5 }}>{approval.saving.mathsTrace}</p>
              </article>
            </div>
            <p className="fine">{approval.simulatedLabel}. Approval happens in the flow below — nothing commits without your Approve.</p>
          </>
        ) : (
          <p className="lede">No deal yet. Start a requirement below and your agents will bring quotes here.</p>
        )}
      </section>

      <section id="new-requirement" className="site-section portal-section">
        <VyapaarSetuApp embedded />
      </section>

      <section id="activity" className="site-section portal-section">
        <h2>Activity</h2>
        {audit && audit.entries.length > 0 ? (
          <div className="activity">
            {audit.entries.slice(0, 10).map((entry) => (
              <div key={entry.id} className="act-row">
                <span className="when mono">
                  {new Date(entry.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </span>
                <span><b>{entry.actor}</b> — {entry.detail}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="lede">No activity recorded yet. Guard blocks, quotes and approvals will appear here.</p>
        )}
        <p className="fine">
          <a href="/settings/team" className="subtle-link">Manage team and workspace settings</a>
          {" "}· <a href="/" className="subtle-link">Back to the public website</a>
        </p>
      </section>
    </main>
  );
}
