# VyapaarSetu

**An AI procurement team for micro-founders.** A founder sends a voice note in
their own language; a team of agents sources suppliers, negotiates in parallel,
pools demand silently with nearby founders, and brings back one
approval-ready deal. Nothing commits without the founder's approval.

- **Live:** https://vyapaarsetu-ai.vercel.app
- **Event:** GHCI 27 (AnitaB.org India) — Human-Centered AI: Solving for Scale, Solving for All
- **Team:** TEAM SON — Dhyey Patel (lead), Kartikey Singh, Khushi Purwar
- **Track:** PS1 Founder's Edge

## Batch 1 — production foundation (auth, multi-tenancy, security, audit)

Email/password accounts with scrypt hashing, DB-backed hashed sessions,
isolated workspaces with owner/approver/buyer/viewer RBAC, single-use email
verification / password reset / team invites, Postgres rate limiting, CSRF
same-origin checks, security headers, and a hash-chained append-only audit
log (database trigger blocks UPDATE/DELETE). Pages: `/login`, `/signup`,
`/verify-email`, `/forgot-password`, `/reset-password`, `/settings/team`.
English only throughout the product.

Required environment before deploying Batch 1: `SESSION_SECRET` (at least
32 characters, generate with `openssl rand -base64 32`) and `APP_URL` set to
the production domain, in Vercel for Production/Preview/Development. Auth
routes return a clear 503 until `SESSION_SECRET` is set. Batch 1 tables
auto-create idempotently on first API use (same auto-init as the demo
tables); `drizzle/0001_batch1_auth_security.sql` is the versioned record.
Transactional email is not connected yet: the app never claims a
verification or reset email was sent until a provider is configured.

## Stack

Next.js (App Router, TypeScript) on Vercel · Neon Postgres via
`@neondatabase/serverless` + Drizzle ORM · deterministic money engine in
integer paise with tests. The LLM talks; code calculates money.

## How it works

Home → Plan → Live negotiation → Pooling reveal → Guard blocks → Approval gate → Done

- **Money engine** (`src/lib/money.ts`): landed = base + freight + GST;
  saving = (ceiling − best) × quantity. Demo: ceiling ₹15.00, best ₹13.90,
  1,000 jars, saving ₹1,100.
- **Silent pooling:** five founders, 5,000 pooled units, separate invoices
  and deliveries, no names shared.
- **Guard** (`src/lib/guard.ts`): hidden-freight quotes rejected server-side;
  supplier prompt-injection screened as untrusted input; both recorded in
  `guard_events` + `audit_log`.
- **Agent browser proof:** simulated supplier catalogue pages are read and
  structured price/freight/GST terms extracted into `browser_proofs`.
  Read-only — never orders, pays, or commits.
- **Approval gate:** `POST /api/approve` is the only path that creates an
  order row; `POST /api/reject` creates zero orders.
- **No TTS:** the approval summary is a text transcript (real recorded voice
  is a later build-phase step, preloaded for instant playback).
- **LLM agent negotiation** (`src/lib/negotiation.ts`): the Negotiator agent
  bargains in English with three simulated supplier personas (PackPro,
  JarWala, Shree Packaging), up to 4 rounds each, in parallel. Every supplier
  message passes Guard injection screening before the Negotiator sees it
  (blocked text never enters a Negotiator prompt), and every offer's landed
  price is computed by the money engine from base/freight/GST components —
  below-floor or above-ceiling offers are invalid, never eligible. The full
  transcript is persisted in `negotiation_messages` with a per-message
  `provider` column, plus `negotiation.started/round/completed` audit events.

## API

| Route | Purpose |
|---|---|
| `POST /api/intent` | Record founder intent |
| `GET /api/quotes` | Quotes with landed breakdown, guard verdicts, browser proofs |
| `POST /api/pool/join` | Join the silent pool |
| `GET /api/approval` | Best eligible deal + maths trace + Hindi summary |
| `POST /api/approve` | Approval gate — creates the (simulated) order |
| `POST /api/reject` | Reject — zero orders |
| `GET /api/audit` | Audit log |
| `POST /api/negotiate` | Run agent negotiation; returns transcript + engine-validated final offers + provider |
| `GET /api/negotiate` | Latest persisted negotiation transcript |

## LLM key (live negotiation)

Supplier personas are always simulated and labelled as such. The negotiation
*reasoning* becomes live when an LLM key is present:

1. Get a key (Gemini via Google AI Studio, or OpenAI).
2. In Vercel → Project → Settings → Environment Variables, add
   `GEMINI_API_KEY` (preferred) or `OPENAI_API_KEY` for Production (and
   Preview/Development if wanted). Optional: `GEMINI_MODEL`
   (default `gemini-2.5-flash`) / `OPENAI_MODEL` (default `gpt-4o-mini`).
3. **Redeploy** — Vercel env vars apply to new deployments, so trigger a
   redeploy after adding the key. No code change needed; the next
   `POST /api/negotiate` lights up automatically and reports
   `provider: "gemini"` (or `"openai"`).

With **no key**, a deterministic scripted negotiation runs instead and is
honestly labelled `provider: "fallback"` /
“Scripted fallback — add GEMINI_API_KEY for live LLM negotiation” in the API
and UI. Fallback output is never presented as LLM output. If the LLM errors
mid-negotiation, affected rounds fall back to the script and the provider
label says so.

## Honest labels

The January demo uses a **simulated supplier network** and simulated
catalogue pages, labelled in the database (`simulated` flags), API payloads
and UI. No real order, payment, or saving occurs in the demo. Negotiation
supplier personas are simulated too; only the agent reasoning is live, and
only when an LLM key is configured — otherwise the scripted fallback is
labelled as fallback everywhere.

## Run locally

```bash
npm install
cp .env.example .env.local   # put your Neon pooled DATABASE_URL in .env.local
npm run db:push              # create tables in Neon
npm run db:seed              # idempotent simulated seed
npm test                     # money engine + guard tests
npm run typecheck
npm run dev
```

`DATABASE_URL` is read from the environment only. Never commit `.env.local`
(it is gitignored).

## Deploy (Vercel)

1. Push this repo to GitHub.
2. Import it in Vercel; framework preset: Next.js.
3. Add `DATABASE_URL` (Neon pooled connection string) for Production,
   Preview and Development.
4. No manual database step: the first API call auto-initialises Neon
   (`ensureInitialised()` in `src/db/init.ts` — `CREATE TABLE IF NOT EXISTS`
   for all 10 tables plus the idempotent simulated seed; never drops data,
   never creates orders). `db:push` / `db:seed` remain available locally.
5. Deploy and confirm the `vyapaarsetu-ai.vercel.app` domain.
6. Smoke test: `GET /api/quotes` (₹13.90 / ₹14.60 / ₹15.40 + proofs +
   guard events), `GET /api/audit` (`network.simulated_seeded`, and after
   approve: `approval.approved` + `order.simulated_created`).

Revenue model: 1.5–3% success fee on verified savings.
