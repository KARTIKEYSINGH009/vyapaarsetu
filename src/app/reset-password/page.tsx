"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import React, { Suspense, useState } from "react";

function ResetPasswordInner() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!token) {
      setError("Reset token is missing from the link.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Password reset failed.");
        return;
      }
      setDone(true);
      window.setTimeout(() => router.push("/login"), 1200);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="stage">
      <div className="screen-frame" style={{ maxWidth: 420 }}>
        <Link href="/" className="wordmark" style={{ marginBottom: 24, textDecoration: "none" }}>
          VyapaarSetu
        </Link>
        <h1 className="greeting" style={{ fontSize: 26, marginBottom: 8 }}>
          Choose a new password
        </h1>
        <form className="card" onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label className="field-label">
            <span>New password</span>
            <input
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 10 characters"
              className="field-input"
            />
          </label>
          {done && <div className="notice-ok">Password updated and all sessions revoked. Redirecting to sign in...</div>}
          {error && <div className="notice-warn" role="alert">{error}</div>}
          <button type="submit" className="btn btn-coral btn-coral-lg" disabled={busy || done}>
            {busy ? "Updating..." : "Update password"}
          </button>
        </form>
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className="stage"><p className="card-sub">Loading...</p></main>}>
      <ResetPasswordInner />
    </Suspense>
  );
}
