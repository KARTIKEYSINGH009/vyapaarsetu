"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState } from "react";

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [city, setCity] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [devPreviewUrl, setDevPreviewUrl] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!termsAccepted) {
      setError("Please accept the Terms and Privacy Policy to continue.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          businessName,
          city: city.trim() || undefined,
          email,
          password,
          termsAccepted: true,
          consentVersion: "v1.0-2026",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not create workspace.");
        return;
      }
      const verification = data.emailVerification ?? {};
      if (verification.devPreviewUrl) {
        setDevPreviewUrl(verification.devPreviewUrl);
        setNotice("Workspace created. Email delivery is not connected yet, so use this development verification link:");
        return;
      }
      if (!verification.sent) {
        setNotice(
          "Workspace created. Email delivery is not connected yet, so no verification email was sent. " +
            "You can use your workspace now; email verification will be required before accepting team invitations."
        );
        return;
      }
      router.push("/settings/team");
      router.refresh();
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="stage">
      <div className="screen-frame" style={{ maxWidth: 460 }}>
        <Link href="/" className="wordmark" style={{ marginBottom: 20, textDecoration: "none" }}>
          VyapaarSetu
        </Link>
        <h1 className="greeting" style={{ fontSize: 28, marginBottom: 8 }}>
          Create your workspace
        </h1>
        <p className="card-sub" style={{ marginBottom: 22, textAlign: "center" }}>
          Every business gets an isolated procurement workspace.
        </p>

        <form className="card" onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
          <label className="field-label">
            <span>Full name</span>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Aarav Sharma" className="field-input" />
          </label>

          <label className="field-label">
            <span>Business name</span>
            <input required value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Kothri Pickle Co." className="field-input" />
          </label>

          <label className="field-label">
            <span>City (optional)</span>
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Indore" className="field-input" />
          </label>

          <label className="field-label">
            <span>Work email</span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="founder@company.com" className="field-input" />
          </label>

          <label className="field-label">
            <span>Password</span>
            <input type="password" required minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 10 characters" className="field-input" />
          </label>

          <label style={{ display: "flex", alignItems: "flex-start", gap: 10, fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              style={{ marginTop: 3, width: 16, height: 16, accentColor: "var(--coral)" }}
            />
            <span>
              I consent to the processing of my account and procurement data under the Terms of Service and Privacy Policy (consent v1.0-2026).
            </span>
          </label>

          {error && (
            <div className="notice-warn" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="notice-ok" role="status">
              {notice}
              {devPreviewUrl && (
                <div className="code-box" style={{ marginTop: 10 }}>
                  <a href={devPreviewUrl}>{devPreviewUrl}</a>
                </div>
              )}
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-coral"
                  onClick={() => { router.push("/settings/team"); router.refresh(); }}
                >
                  Continue to workspace
                </button>
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-coral btn-coral-lg" disabled={busy}>
            {busy ? "Creating workspace..." : "Create workspace"}
          </button>
        </form>

        <p className="reassure-line">
          Already have an account?{" "}
          <Link href="/login" className="subtle-link" style={{ marginTop: 0 }}>
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
