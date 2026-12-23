"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useRef, useState } from "react";

function VerifyEmailInner() {
  const params = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("Verifying your email address...");

  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (!token) {
      setStatus("error");
      setMessage("Verification token is missing from the link.");
      return;
    }

    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Verification failed.");
        setStatus("ok");
        setMessage("Email verified. You can now accept team invitations.");
      })
      .catch((err) => {
        setStatus("error");
        setMessage(err instanceof Error ? err.message : "Verification failed.");
      });
  }, [token]);

  return (
    <main className="stage">
      <div className="screen-frame" style={{ maxWidth: 420 }}>
        <Link href="/" className="wordmark" style={{ marginBottom: 24, textDecoration: "none" }}>
          VyapaarSetu
        </Link>
        <div className="card" style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 14 }}>
          <h1 className="card-title">
            {status === "ok" ? "Email verified" : status === "error" ? "Link invalid" : "Verifying..."}
          </h1>
          <p className="card-sub" style={{ margin: 0 }}>{message}</p>
          <Link href="/settings/team" className="btn btn-coral" style={{ textDecoration: "none" }}>
            Go to workspace
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<main className="stage"><p className="card-sub">Loading...</p></main>}>
      <VerifyEmailInner />
    </Suspense>
  );
}
