import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VyapaarSetu — AI procurement team for micro-founders",
  description:
    "A founder sends a voice note; an agent team sources, negotiates, pools silently and brings one approval-ready deal. GHCI 27, TEAM SON. Simulated supplier network demo.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
