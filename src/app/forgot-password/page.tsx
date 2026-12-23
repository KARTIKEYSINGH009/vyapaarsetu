"use client";

import Link from "next/link";
import React, { useState } from "react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Request failed.");
        return;
      }
      setMessage(
        data.devPreviewUrl
          ? `${data.message} Development preview link: ${data.devPreviewUrl}`
          : data.message
      );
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
          Reset password
        </h1>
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
          {message && <div className="notice-ok">{message}</div>}
          {error && <div className="notice-warn" role="alert">{error}</div>}
          <button type="submit" className="btn btn-coral btn-coral-lg" disabled={busy}>
            {busy ? "Submitting..." : "Send reset link"}
          </button>
        </form>
        <p className="reassure-line">
          <Link href="/login" className="subtle-link" style={{ marginTop: 0 }}>
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
