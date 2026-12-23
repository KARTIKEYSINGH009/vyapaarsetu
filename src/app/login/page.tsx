"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import React, { Suspense, useState } from "react";

function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return "/settings/team";
  }
  return raw;
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = safeNext(params.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Sign in failed. Check your credentials.");
        return;
      }
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error. Check your connection and try again.");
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
        <h1 className="greeting" style={{ fontSize: 28, marginBottom: 8 }}>
          Sign in
        </h1>
        <p className="card-sub" style={{ marginBottom: 24, textAlign: "center" }}>
          Access your private procurement workspace.
        </p>

        <form className="card" onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label className="field-label">
            <span>Work email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="founder@company.com"
              className="field-input"
            />
          </label>

          <label className="field-label">
            <span>Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 10 characters"
              className="field-input"
            />
          </label>

          {error && (
            <div className="notice-warn" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-coral btn-coral-lg" disabled={busy}>
            {busy ? "Signing in..." : "Sign in"}
          </button>

          <Link href="/forgot-password" className="subtle-link" style={{ marginTop: 4, textAlign: "center" }}>
            Forgot password?
          </Link>
        </form>

        <p className="reassure-line">
          New business?{" "}
          <Link href="/signup" className="subtle-link" style={{ marginTop: 0 }}>
            Create a workspace
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="stage"><p className="card-sub">Loading...</p></main>}>
      <LoginForm />
    </Suspense>
  );
}
