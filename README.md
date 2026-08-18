# Social Ad Generator (working name)

A simple, copy-ready AI ad generator for social media — the first phase of a larger product aimed at being a genuinely easy, affordable alternative to tools like tryholo.ai and SocialBee.

> **Naming note:** "Social Ad Generator" is a placeholder. Rename freely — it hasn't shipped anywhere yet.

## Status

**Phase −1 (in development).** This is the no-login-required, no-OAuth generator: describe what you're advertising, get an AI-generated ad, pick a platform, get it reformatted correctly, copy the text and download the image. No social account connections and no scheduling yet — that's Phase 0 and later.

## Why this exists

Competitive research (see `docs/product-spec.md` §1.1) found that current tools split into two camps: some generate strong on-brand content but don't publish it directly (Holo/tryholo.ai), others publish reliably but treat AI content generation as a secondary or gated feature (SocialBee, Buffer, Publer). Nothing currently does both, simply. Phase −1 tests the highest-risk assumption in that thesis — is the generated content actually good enough to matter — before any time is spent on the much heavier OAuth integration work required to publish directly.

## Documentation

Start here, in this order:

1. [`docs/phase-minus-1-scope.md`](docs/phase-minus-1-scope.md) — what to build right now. The implementation spec.
2. [`CLAUDE.md`](CLAUDE.md) — locked technical/product decisions and working conventions for anyone (human or agent) writing code here.
3. [`docs/product-spec.md`](docs/product-spec.md) — full product concept: positioning, both user flows (Phase −1 and the full OAuth-connected product), MVP feature scope, and pricing.
4. [`docs/technical-plan.md`](docs/technical-plan.md) — full technical architecture, including the Phase 0+ OAuth/publishing work that comes after this phase.

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in ANTHROPIC_API_KEY and OPENAI_API_KEY
npm run dev
```

(The above assumes the Next.js scaffold described in `CLAUDE.md` has been created — if `package.json` here is still the placeholder version, that scaffolding is the first task.)

## License

Not yet decided / private.
