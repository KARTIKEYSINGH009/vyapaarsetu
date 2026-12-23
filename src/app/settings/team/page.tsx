"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import React, { Suspense, useCallback, useEffect, useState } from "react";

interface Member {
  memberId: string;
  userId: string;
  email: string;
  fullName: string;
  role: string;
}

interface PendingInvite {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
}

interface WorkspaceInfo {
  id: string;
  name: string;
  slug: string;
  role: string;
}

function TeamSettingsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const inviteTokenFromUrl = params.get("invite");

  const [userEmail, setUserEmail] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
  const [activeWs, setActiveWs] = useState<WorkspaceInfo | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"approver" | "buyer" | "viewer">("buyer");
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    const meRes = await fetch("/api/auth/me", { cache: "no-store" });
    if (meRes.status === 401) {
      router.replace("/login?next=/settings/team");
      return;
    }
    const me = await meRes.json();
    setUserEmail(me.user.email);
    setEmailVerified(Boolean(me.user.emailVerified));
    setWorkspaces(me.workspaces);
    setActiveWs(me.activeWorkspace);
    setPermissions(me.permissions ?? []);

    if ((me.permissions ?? []).includes("member:read")) {
      const mRes = await fetch("/api/workspaces/members", { cache: "no-store" });
      if (mRes.ok) {
        const mData = await mRes.json();
        setMembers(mData.members ?? []);
        setPendingInvites(mData.pendingInvites ?? []);
      }
    }
  }, [router]);

  useEffect(() => {
    loadAll().catch(() => setErrorMsg("Failed to load workspace settings."));
  }, [loadAll]);

  const handleAcceptInvite = async () => {
    if (!inviteTokenFromUrl) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/workspaces/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: inviteTokenFromUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not accept invite.");
      setStatusMsg("Joined workspace successfully.");
      router.replace("/settings/team");
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invite failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchWorkspace = async (workspaceId: string) => {
    setErrorMsg(null);
    const res = await fetch("/api/workspaces/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId }),
    });
    if (res.ok) await loadAll();
    else setErrorMsg("Could not switch workspace.");
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setCreatedInviteUrl(null);
    try {
      const res = await fetch("/api/workspaces/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to create invite.");
      setCreatedInviteUrl(data.inviteUrl);
      setInviteEmail("");
      setStatusMsg("Single-use invite link created (valid for 72 hours).");
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invite failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    setErrorMsg(null);
    const res = await fetch("/api/workspaces/members", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteId }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErrorMsg(data.error ?? "Failed to revoke invite.");
      return;
    }
    setStatusMsg("Invite revoked.");
    await loadAll();
  };

  const handleRemove = async (memberId: string) => {
    setErrorMsg(null);
    const res = await fetch("/api/workspaces/members", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error ?? "Could not remove member.");
      return;
    }
    await loadAll();
  };

  const handleLogout = async (allDevices: boolean) => {
    await fetch(allDevices ? "/api/auth/logout-all" : "/api/auth/logout", {
      method: "POST",
    });
    router.push("/");
    router.refresh();
  };

  const canManage = permissions.includes("member:manage");

  return (
    <main className="stage">
      <div className="screen-frame" style={{ maxWidth: 560, alignItems: "stretch", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Link href="/" className="wordmark" style={{ textDecoration: "none" }}>
            VyapaarSetu
          </Link>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" className="btn btn-quiet" onClick={() => handleLogout(false)}>
              Sign out
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => handleLogout(true)}>
              Sign out all devices
            </button>
          </div>
        </div>

        {!emailVerified && userEmail && (
          <div className="notice-warn">
            Your email is unverified. Accepting team invitations requires a verified email address.
          </div>
        )}

        <div className="card" style={{ maxWidth: "100%" }}>
          <div className="card-head">
            <div>
              <h1 className="card-title">{activeWs?.name ?? "Workspace"}</h1>
              <p className="card-sub">
                {userEmail} · role: <strong>{activeWs?.role ?? "-"}</strong>
              </p>
            </div>
            {workspaces.length > 1 && (
              <select
                value={activeWs?.id ?? ""}
                onChange={(e) => handleSwitchWorkspace(e.target.value)}
                className="field-input"
                style={{ width: "auto", minHeight: 36 }}
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {inviteTokenFromUrl && (
            <div className="detail-block" style={{ marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <span>You have a pending workspace invitation.</span>
              <button type="button" className="btn btn-coral" disabled={busy || !emailVerified} onClick={handleAcceptInvite}>
                Accept invite
              </button>
            </div>
          )}

          <h2 style={{ fontSize: 13, fontWeight: 500, margin: "4px 0 8px" }}>
            Team members ({members.length})
          </h2>
          <div className="kv-list">
            {members.map((m) => (
              <div className="kv-row" key={m.memberId}>
                <div>
                  <div style={{ fontWeight: 500 }}>{m.fullName}</div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>{m.email}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="sim-tag">{m.role}</span>
                  {canManage && (
                    <button
                      type="button"
                      className="btn btn-quiet"
                      style={{ minHeight: 32, padding: "0 10px", fontSize: 12 }}
                      onClick={() => handleRemove(m.memberId)}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {pendingInvites.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <h3 style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 6px" }}>
                Pending invites ({pendingInvites.length})
              </h3>
              {pendingInvites.map((inv) => (
                <div className="kv-row" key={inv.id} style={{ fontSize: 13 }}>
                  <span>{inv.email}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="sim-tag">{inv.role}</span>
                    {canManage && (
                      <button
                        type="button"
                        className="btn btn-quiet"
                        style={{ minHeight: 30, padding: "0 10px", fontSize: 12 }}
                        onClick={() => handleRevokeInvite(inv.id)}
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {canManage && (
          <form className="card" style={{ maxWidth: "100%", display: "flex", flexDirection: "column", gap: 12 }} onSubmit={handleInvite}>
            <h2 className="card-title" style={{ fontSize: 16 }}>Invite team member</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 124px", gap: 8 }}>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="manager@company.com"
                className="field-input"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as "approver" | "buyer" | "viewer")}
                className="field-input"
              >
                <option value="buyer">Buyer</option>
                <option value="approver">Approver</option>
                <option value="viewer">Viewer</option>
              </select>
            </div>
            <button type="submit" className="btn btn-coral" disabled={busy}>
              Generate invite link
            </button>

            {createdInviteUrl && (
              <div className="detail-block">
                <div style={{ fontSize: 12, color: "var(--muted)" }}>
                  Single-use link (72h validity):
                </div>
                <pre className="code-box">{createdInviteUrl}</pre>
              </div>
            )}
          </form>
        )}

        {statusMsg && <div className="notice-ok">{statusMsg}</div>}
        {errorMsg && <div className="notice-warn" role="alert">{errorMsg}</div>}
      </div>
    </main>
  );
}

export default function TeamSettingsPage() {
  return (
    <Suspense fallback={<main className="stage"><p className="card-sub">Loading workspace...</p></main>}>
      <TeamSettingsInner />
    </Suspense>
  );
}
