# CLAUDE.md

Guidance for any Claude Code session working in this repository. Read this file first, every session, before touching code.

## What this project is

A simple, AI-powered social media ad generator. The wedge: existing tools (tryholo.ai/Holo, SocialBee, Buffer, Publer) either generate on-brand content but don't publish it directly, or publish reliably but treat AI content help as a secondary/gated feature. This product does both, simply — but we are **not** building both at once. See "Current phase" below.

Full background, competitive research, and reasoning live in `docs/`. This file is the operating summary — when it and a doc in `docs/` disagree, the more detailed doc in `docs/` is the source of truth; update this file to match rather than trusting stale context here.

## Current phase: Phase −1 (build this now)

We are building the **copy-ready ad generator only**. No OAuth, no social account connections, no scheduling, no database of connected accounts, no job queue. Full scope: `docs/phase-minus-1-scope.md`.

One-line flow: user describes what they're advertising (or pastes a URL) → AI generates one ad concept (headline, body, CTA/hashtags, image) → user picks a platform via radio button → content reformats to that platform's spec → user clicks "Copy text" and "Download image" and posts it themselves.

**Do not build ahead into Phase 0 (OAuth) work.** No social login buttons, no "connect account" UI, no publish/schedule functionality, no token storage. That's explicitly out of scope until Phase −1 has shipped and been validated with real users. If a task seems to require OAuth, stop and flag it rather than building a workaround.

## Locked decisions (don't relitigate without asking)

- **Text generation:** Claude Sonnet 5 for the core ad concept, Claude Haiku 4.5 for the per-platform reformat pass. Generate the core message once; reformat cheaply per platform rather than regenerating from scratch.
- **Image generation:** GPT Image 1.5, **medium quality only**, generated once per ad at the largest portrait canvas the API supports (1024×1536) and cropped down per platform — see `docs/phase-minus-1-scope.md` §4.3 for why (needs to cover TikTok's 9:16 cover without upscaling). No quality selector, no credit system — this is a deliberate simplicity decision, not an oversight. Note: the §1.6 cost model in `docs/product-spec.md` was computed against a 1024×1024 canvas; a 1024×1536 canvas may cost more per image at medium quality — re-verify against current GPT Image 1.5 pricing before treating the margin numbers there as final.
- **Pricing (Phase −1):** Free tier — 5 generations/month, no card required. Paid tier — $9/month, up to 100 generations/month. Both are flat; no usage-based billing UI.
- **Cost target:** ~$0.042 in API cost per generated post at the above model/quality settings. The $9/mo tier should hold roughly 53% gross margin at full usage (100 posts/mo) — if a prompt or flow change meaningfully raises token counts or forces high-quality images, that margin assumption breaks and should be re-checked against `docs/product-spec.md` §1.6.
- **Platform formatting rules:** character-limit sweet spots and image dimensions per platform are specified in `docs/phase-minus-1-scope.md` — use that table, don't estimate.
- **No native mobile app.** Responsive web only.
- **No brand profile database yet.** Phase −1 reads a website URL (if provided) once per request for context; it does not persist a reusable Brand Profile. That persistence layer is Phase 0+ work.

## Stack

- Frontend: Next.js (React), TypeScript, responsive/mobile-friendly by default.
- Backend: Next.js API routes (or a thin separate Node/TypeScript service if the frontend framework changes) — no need for a standalone backend service at Phase −1 scale.
- AI: Anthropic API (Claude Sonnet 5 + Haiku 4.5) for text, OpenAI API (GPT Image 1.5) for images.
- No database required for Phase −1 MVP. If usage history/analytics becomes useful, a lightweight store (e.g., SQLite or a hosted Postgres) can be added later — don't add one preemptively.
- Hosting target: Vercel (frontend/API routes) — matches the Next.js choice and needs no separate infra at this stage.

Full stack rationale (including Phase 0+ additions — Postgres, Redis/BullMQ, S3-compatible storage, managed auth): `docs/technical-plan.md` §2.1.

## Environment variables

See `.env.example`. At minimum for Phase −1:

- `ANTHROPIC_API_KEY`
- `OPENAI_API_KEY`

Do not add OAuth app credentials (Meta, LinkedIn, TikTok, X) yet — there's nothing to connect them to until Phase 0.

## Repo structure (target)

```
/
├── CLAUDE.md                 # this file
├── README.md
├── docs/
│   ├── product-spec.md       # positioning, user flows, MVP scope, pricing (full product)
│   ├── technical-plan.md     # architecture, OAuth research, roadmap (full product)
│   └── phase-minus-1-scope.md# what to actually build right now — start here for implementation
├── src/ (or app/, depending on Next.js routing choice)
│   ├── app/ or pages/
│   ├── components/
│   └── lib/
│       ├── ai/                # prompt templates, generation + reformat calls
│       └── formatting/        # per-platform spec rules (chars, image dims)
├── .env.example
└── package.json
```

This structure doesn't exist yet beyond `docs/` — creating it is the first implementation task.

## Working conventions

- TypeScript everywhere; avoid `any`.
- Keep the two LLM calls (core generation, platform reformat) as separate, named functions in `lib/ai/` — don't collapse them into one giant prompt, since the cost model and the "why this isn't throwaway work" reasoning (see `docs/product-spec.md` §1.2) depend on that split carrying forward into Phase 0's publish pipeline unchanged.
- Formatting rules (char limits, image dimensions) belong in data/config, not hardcoded inline in components — Phase 0 will need to reuse them in a queue worker, not just the UI.
- "Copy text" must copy plain text (no markdown artifacts leaking from the LLM output). "Download image" must export the exact pixel dimensions specified per platform, not just the aspect ratio.
- Optimize for shipping the validation loop fast — this phase exists to get real user feedback quickly, not to be feature-complete. When in doubt, cut scope rather than gold-plate.

## Open items (not blocking Phase −1, don't start yet)

- OAuth build-vs-buy decision for Phase 0 (direct integration vs. a unified API like Ayrshare) — see `docs/technical-plan.md` §2.3.
- TikTok Content Posting API audit — has a long, unpredictable lead time; worth starting in parallel once Phase 0 begins, not before.
- Pinterest API v5 access requirements — not fully verified, confirm before committing to a launch platform.

These are logged here so a future session picks them up in the right order — not because they're relevant to what's being built today.
