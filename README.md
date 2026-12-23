# VyapaarSetu

**An AI procurement team for micro-founders.** A founder sends a voice note in their own language; a team of agents sources suppliers, negotiates in parallel, pools demand silently with nearby founders, and brings back one approval-ready deal. Nothing commits without the founder's approval.

- **Live:** https://vyapaarsetu-ai.vercel.app
- **Event:** GHCI 27 (AnitaB.org India) — Human-Centered AI: Solving for Scale, Solving for All
- **Team:** TEAM SON — Dhyey Patel (lead), Kartikey Singh, Khushi Purwar
- **Track:** PS1 Founder's Edge

## How it works

Home → Plan → Live negotiation → Pooling reveal → Guard blocks → Approval gate → Done

- **Deterministic money engine:** landed cost = base + freight + GST; saving = (ceiling − best) × quantity. The LLM talks; code calculates money. Demo: ceiling ₹15.00, best ₹13.90, 1,000 jars, saving ₹1,100.
- **Silent pooling:** five founders, 5,000 pooled units, separate invoices and deliveries, no names shared.
- **Guard:** hidden-freight quotes are rejected and supplier prompt-injection is screened as untrusted input; both are audit-logged.
- **Agent browser proof:** supplier catalogue pages are read and structured price/freight/GST terms extracted with proof. The browser only reads — it never orders, pays, or commits.
- **Approval gate:** no order exists until the founder approves.

## Honest labels

The January demo uses a **simulated supplier network** and simulated catalogue pages, labelled as such in the product. No real order, payment, or saving occurs in the demo.

## Roadmap

Full-stack application (Next.js + Neon Postgres) in progress during the Round 2 build window, 24 Dec 2026 – 3 Jan 2027. Windows app after the website is solid.

Revenue model: 1.5–3% success fee on verified savings.
