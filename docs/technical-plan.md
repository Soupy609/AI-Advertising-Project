# Technical Architecture Plan

*Covers the full product, including Phase 0+ work that comes after Phase −1 ships. For what to build right now, see `phase-minus-1-scope.md`.*

## 2.1 System Overview

Five moving pieces for the full product: a responsive web app; a backend API; a Postgres database; a background job queue that handles scheduling, retries, and token refresh; and an AI content pipeline that turns a Brand Profile plus a content request into platform-ready drafts.

| Layer | Recommendation |
|---|---|
| Frontend | Next.js (React), responsive from day one so mobile web works well without a native app |
| Backend API | Node.js / TypeScript (keeps one language across the stack; strong SDK support for every platform's OAuth flow) |
| Database | PostgreSQL — users, brand profiles, connected accounts, posts, schedule state |
| Job queue | Redis + BullMQ for scheduled publishing, retries with backoff, and token refresh jobs |
| Media storage | S3-compatible object storage (e.g., Cloudflare R2) for generated images/video |
| AI content | LLM API (Anthropic/OpenAI) for on-brand text, grounded in the stored Brand Profile; image generation or curated stock for MVP |
| User auth | Managed auth provider (e.g., Clerk or Supabase Auth) for the app's own login — separate from each platform's OAuth |
| Hosting | Vercel (frontend) + Render or Fly.io (backend/queue workers) — minimal ops overhead for a small team |

Only the frontend, a lightweight backend endpoint, and the AI content pipeline are needed for Phase −1 — see §2.2 and `phase-minus-1-scope.md`. The database, job queue, and token handling arrive with OAuth in Phase 0.

## 2.2 Phase −1 Build: No OAuth Needed

This phase only needs three of the five pieces above: the frontend, a lightweight backend endpoint, and the AI content pipeline (§2.7). No database of connected accounts, no job queue, no token handling — those all arrive with OAuth in Phase 0. The one new piece of engineering is a small formatting engine that adapts one generated concept to each platform's spec (full table in `phase-minus-1-scope.md`).

Implementation notes: generate the core headline/body/CTA once, then apply per-platform trim/expand rules rather than re-generating from scratch per platform (cheaper, faster, and keeps the message consistent across platforms). For the image, generate at the largest needed canvas and crop down per platform rather than generating separately for each. "Copy text" should copy plain text (no markdown artifacts); "Download image" should export the exact pixel dimensions from the table, not just the aspect ratio, so nothing needs manual resizing.

## 2.3 Build vs. Buy for the Posting Layer — the key decision (Phase 0, not yet)

There are two ways to get OAuth-connected posting working: build direct integrations with each platform's own API, or use a unified posting API (e.g., Ayrshare) that handles many platforms behind one interface.

**Unified API (e.g., Ayrshare):**
- Fast to MVP — days rather than months, since the OAuth plumbing and per-platform quirks are already handled.
- But it costs real money at scale: Ayrshare's 2026 pricing runs $149–$599/mo for 1–30 profiles, with per-profile overages beyond that. At 100 customers, the posting infrastructure alone could run roughly $1,200/mo — about 31% of revenue if each customer pays $29/mo. Hard to reconcile with the goal of staying genuinely affordable.
- One reported complaint: these services sometimes request broader account permissions than end users expect, which cuts against the trust-building goal.

**Direct integration (recommended path):**
- More upfront engineering per platform, and each platform has its own approval process (see §2.4), but no per-customer posting tax eating into margin — which matters directly for keeping pricing simple and low.
- Recommendation: build direct OAuth integrations, starting with the two platforms that have no direct API cost and the lightest approval bar — Meta (Facebook/Instagram) and LinkedIn. Treat a unified API only as a possible stop-gap for a long-tail platform later, not as the foundation of the product.

**This decision is deliberately deferred until after Phase −1 ships** — see `CLAUDE.md` "Open items."

## 2.4 Per-Platform OAuth & Posting Requirements (2026) (Phase 0, not yet)

These change over time and should be re-verified against each platform's official developer documentation before committing engineering time — the figures below are the best available from current secondary sources.

| Platform | OAuth / posting product | Approval needed before public posting | Direct cost to you |
|---|---|---|---|
| Meta (Facebook Pages + Instagram Business) | Facebook Login for Business + Graph API (2-step: create media container, then publish) | App review required to go beyond test users; no special audit beyond that | None published for the API itself |
| LinkedIn | "Share on LinkedIn" product (personal profile + company page) | Free app review; requires a verified Company Page; LinkedIn can decline at its discretion | None published |
| X (Twitter) | OAuth 2.0 + PKCE, v2 API | No content audit, but default access is pay-per-use | $0.015/post (or $0.20 if it contains a link), $0.005/read — must be priced into any plan that includes X |
| TikTok | TikTok for Developers, Content Posting API | Must pass TikTok's audit to unlock public posting; unaudited apps can only post privately/self-only — budget real weeks-to-months for this | None published, but the audit is a real timeline risk |
| Pinterest | Pinterest API v5 | Standard access approval required for broader publishing scopes — not fully verified, confirm before committing to a launch platform | TBD — verify |

**Practical read:** launch with Meta + LinkedIn, since neither carries a direct per-post cost and both have a bounded, free review process. Submit the TikTok audit early in parallel — its timeline is the least predictable part of the roadmap, and TikTok's "upload to inbox for manual approval" mode is a reasonable fallback if the audit is still pending at launch. Treat X as a paid add-on rather than a default, since every post carries a direct per-post cost that a flat-rate plan would otherwise have to absorb.

## 2.5 Token Handling & Trust (Phase 0, not yet)

- Request only the scopes actually needed to publish — not broad account access — directly addressing the trust complaint seen with unified posting APIs.
- Encrypt stored access/refresh tokens at rest using a managed key service; tokens are never exposed to the frontend.
- A background job refreshes tokens before they expire. If a refresh fails (the user revoked access, a password changed, etc.), mark the account "needs reconnect" and proactively notify the user — the same failure-notification principle applied to authentication, not just publishing.

## 2.6 Publishing Pipeline (Phase 0, not yet)

- Internal platform-agnostic "Publish Job" model; a per-platform adapter validates and formats the content just before send (character limits, image specs, hashtag conventions) so one piece of content can target several platforms correctly.
- BullMQ-based queue with retry and backoff; after retries are exhausted, the job fails loudly — in-app and email — with a one-click retry, rather than failing silently the way reviewers described SocialBee doing.
- Idempotency keys on every publish job to guarantee a retry can never double-post.

## 2.7 AI Content Pipeline

This is the part Phase −1 actually builds (see `phase-minus-1-scope.md` for the concrete implementation spec).

- Brand Profile builder: the site URL is fetched, an LLM extracts voice, offerings, and audience cues, and the palette is pulled from the site's own styling; the result is shown to the user as an editable profile, not a black box. (In Phase −1 this runs once per request, not persisted; persistence is Phase 0+.)
- Per-content-type prompt templates (ad copy, social caption, email) reference the Brand Profile so tone stays consistent without the user re-explaining their brand every time.
- Each generated piece is adapted per connected platform (length, hashtag norms, tone) rather than posting one generic draft everywhere — the same underlying idea, formatted correctly per destination.

## 2.8 Phased Roadmap

**Phase −1 — Copy-Ready Ad Generator (1–2 weeks) — BUILD THIS NOW**
No OAuth. Ship the generator described in `phase-minus-1-scope.md`: text/URL input, AI-generated ad concept, radio-button platform selection, per-platform reformatting, copy-text and download-image. Get this in front of real users immediately — it's the fastest possible test of whether the content itself is good enough to matter.

**Phase 0 — OAuth Prototype (2–4 weeks) — after Phase −1 ships**
Meta + LinkedIn OAuth, connect the Brand Profile system to the same generation engine from Phase −1, and add a "Publish" option next to "Copy" for connected accounts — manual "publish now" only, no scheduling yet. Validate that users who liked the generator will actually trust it to post on their behalf. This is when the build-vs-buy decision (§2.3) gets made and the TikTok audit (§2.4) gets submitted.

**Phase 1 — MVP Launch**
Add the job queue, scheduling, retries, and proactive failure notifications; ship the free tier plus Starter and Growth plans; add the calendar view.

**Phase 2 — Platform Expansion**
Add TikTok and Pinterest (assuming the audit submitted in Phase 0 has cleared); add X as a metered/paid add-on given its per-post cost.

**Phase 3 — Depth**
Basic analytics (best time to post, top-performing content); an opt-in, simplified auto-repost feature for evergreen content — a lighter version of SocialBee's category system, off by default rather than required upfront; revisit a native mobile app if usage data supports it.

## 2.9 Risks & Open Questions

- Platform approval timelines (TikTok's audit, Meta's app review, LinkedIn's discretionary review) are outside your control — build roadmap buffer around them rather than assuming a fixed date.
- X's per-post pricing means any plan that includes X needs that cost modeled in, or X should be metered/add-on rather than bundled into the flat price.
- Pinterest's exact approval requirements weren't fully confirmed in this research and should be checked directly against Pinterest's developer docs before committing it to a launch phase.
- A unified posting API is a legitimate way to demo or validate demand fast, but the Ayrshare math above suggests it should not become the long-term architecture if the goal is to stay simple and affordable for the end user.
