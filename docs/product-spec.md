# Product Concept — Full Spec

*Prepared for Kent. Source of truth for product decisions; technical implementation details live in `technical-plan.md`, and the immediate build scope lives in `phase-minus-1-scope.md`.*

## 1.1 Positioning

One line: connect your accounts once, and get on-brand posts generated and published for you — no setup homework required.

The wedge identified in competitive research (tryholo.ai/Holo, SocialBee, Buffer, Publer) is that no current tool cleanly combines effortless AI content generation with effortless OAuth publishing. Holo generates but (as far as could be confirmed) doesn't post directly — its own site language is "Download & publish." SocialBee, Buffer, and Publer post reliably via OAuth but treat AI content help as secondary, gated to higher tiers, or a thin bolt-on. This product leads with both, together — but builds them in a deliberate sequence (see §1.2 and §1.3) rather than all at once.

**Target user:** solopreneurs, small ecommerce and service businesses, and small marketing teams who want consistent social presence without hiring an agency or learning a project-management-grade tool to get there.

## 1.2 Phase −1: Copy-Ready Ad Generator (No OAuth Required)

Before any OAuth work, ship the part of the product that doesn't depend on it: a tool that generates a genuinely on-brand, platform-formatted ad and hands it to the user ready to paste in themselves. This validates the hardest, most valuable question — does the AI content actually sound right and fit each platform — with zero exposure to Meta/LinkedIn/TikTok/X approval timelines. It also gets something real in front of users in days, not weeks.

**Flow:**

1. User describes what they're advertising — a product, offer, or business — or pastes a website URL for extra context (the same site-reading logic that later powers the full Brand Profile, just used once per request instead of stored).
2. The AI generates one core ad concept: a headline, body copy, a suggested CTA/hashtags, and an image.
3. The user picks a destination with a simple radio button: Instagram, Facebook, LinkedIn, X, TikTok, or Pinterest.
4. The same core message is instantly reformatted to that platform's spec — trimmed or expanded to the engagement sweet spot, hashtag style adjusted, image cropped to the right dimensions (full table in `phase-minus-1-scope.md`).
5. Two one-click actions: **Copy text** and **Download image** — genuinely drop-in ready, with nothing left for the user to resize or trim by hand.
6. No social account connection and no scheduling — the user posts it themselves, wherever and whenever they choose.

**Why this isn't throwaway work:** this is the AI Content Pipeline described in `technical-plan.md` §2.7, minus the publish step. Building it first means that when OAuth lands in Phase 0, the same generation engine simply gains a "Publish" button next to "Copy" — nothing here gets rebuilt.

**Monetization for this phase (decided):** a free tier plus one low-cost paid tier — still just two flat numbers.

- **Free:** 5 generations/month, no card required. Maximizes signups and feedback while the core idea is being validated.
- **Paid:** $9/month, up to 100 generations/month.

At the cost model in §1.6, the paid tier holds roughly 53% gross margin even fully maxed out, so it isn't just a feedback mechanism — it can carry its own weight. This is priced and tracked separately from the Starter/Growth plans below, which are for the full connect-and-publish product.

## 1.3 Core User Flow (Full Product, Once OAuth Ships)

This is the target experience once Phase 0 (OAuth) has shipped. Not being built yet — documented here for direction.

1. Sign up with email or Google — no credit card required for the free tier.
2. Connect a social account via a standard OAuth consent screen (start with Facebook/Instagram or LinkedIn). One button, one platform-native permission prompt — nothing custom or unfamiliar to the user.
3. Paste the business website URL. The Brand Profile (voice, colors, offerings, audience) builds automatically in a couple of minutes and is shown to the user in plain language, editable before anything is generated.
4. Land on a feed of ready-to-review posts, already formatted for the connected platform(s). Approve, tweak, or skip — a fast, low-friction review pattern (the one part of Holo's UX that reviewers consistently liked).
5. One tap: Publish now or Schedule. Because the account is OAuth-connected, this actually posts — there is no download-and-post-elsewhere step.
6. A simple calendar shows everything scheduled across every connected account. If a scheduled post fails for any reason, the user is proactively notified in-app and by email with the reason and a one-click retry — never a silent failure.

## 1.4 MVP Feature List (Full Product)

The goal is a working, genuinely useful loop — connect, generate, publish — rather than a feature-complete platform. Everything below either directly enables that loop or fixes a specific complaint found in competitive research; everything deliberately left out can be added once the core loop is proven. (Applies to the full product, Phase 0 onward — not Phase −1, which is scoped separately in `phase-minus-1-scope.md`.)

| In scope for MVP | Deliberately left out (for now) |
|---|---|
| OAuth connect: Meta (Facebook Page + Instagram Business) and LinkedIn (personal + company page) | TikTok, X, and Pinterest connections (added fast-follow — see `technical-plan.md` §2 for why) |
| Brand Profile built automatically from the user's website URL, editable by the user | Content categories / evergreen auto-recycling engine (SocialBee's core complexity driver) |
| AI-generated post drafts (text + image) matched to brand voice, pre-formatted per platform | Team seats, approval workflows, agency/multi-client dashboards |
| Swipe/approve review UI for fast content selection | Deep analytics, competitor analysis, exportable reports |
| One-click Publish Now or Schedule — goes out directly via the connected account, no export step | AI video generation |
| Simple calendar view across all connected accounts | Long-form content (blog posts, articles) |
| Proactive failure notifications (in-app + email) with a one-click retry | Native mobile app (responsive mobile web is in scope; a native app is not) |
| Transparent pricing page — the price shown is the price paid, no hidden renewal jump | Free trial gimmicks (piece-count caps, card-required trials) |

## 1.5 Pricing Model (Full Product)

Principles, drawn directly from what frustrated reviewers about the competitors: the price shown is the price paid (no promo-then-surprise-renewal), a genuine no-card free tier exists so people can try it before trusting it with their accounts, and pricing is flat per account tier rather than confusing per-channel or per-category math. These tiers are for the full connect-and-publish product (Phase 0 onward) — Phase −1's generator is priced separately and more cheaply, per §1.2.

| Plan | Price | What's included |
|---|---|---|
| Free | $0, no card required | 1 connected account, 1 brand profile, 5 AI-generated posts/mo, manual publish only (no scheduling) |
| Starter | $15/mo (or $150/yr) | Up to 4 connected accounts, 1 brand profile, 60 scheduled AI posts/mo, calendar view, failure alerts |
| Growth | $29/mo (or $290/yr) | Up to 10 connected accounts, 3 brand profiles, 300 scheduled AI posts/mo (fair-use), basic best-time-to-post insight |

No agency or enterprise tier at launch — that segment isn't the wedge, and building for it now would pull the product toward the same complexity being avoided. It can be revisited once the core product has traction.

## 1.6 API Cost Check — Heaviest Usage Per Tier

Costs computed at the maximum monthly generation cap for each tier, using API pricing current as of August 2026, to confirm margin holds even for the heaviest users. One generated post = one core copy generation, one platform-specific reformat, and one image.

| Component | Model | Cost per post |
|---|---|---|
| Core ad copy (headline, body, CTA/hashtags) | Claude Sonnet 5 (~1,500 in / ~400 out tokens) | $0.007 |
| Platform reformat (one platform, per the radio-button flow) | Claude Haiku 4.5 (~600 in / ~150 out tokens) | $0.001 |
| Image (medium quality, 1024×1024 — the flat default for every tier) | GPT Image 1.5 | $0.034 |
| **Total per post** | | **≈ $0.042** |

All generated images use medium quality, for every tier, with no quality selector or credit system. That single decision keeps this cost model predictable and keeps the pricing page down to three flat numbers — worth protecting, since a quality toggle is exactly the kind of "simple choice that isn't" that made the competitors harder to use.

| Tier | Price | Monthly cap | API cost at full usage | Cost as % of price |
|---|---|---|---|---|
| Free | $0/mo | 5 posts | $0.21 | — (an acquisition cost, not revenue) |
| Starter | $15/mo | 60 posts | $2.52 | 17% (83% gross margin) |
| Growth | $29/mo | 300 posts | $12.60 | 43% (57% gross margin) |

Even fully maxed out, every paid tier stays comfortably profitable on API costs alone — Starter at 83% gross margin, Growth at 57%, both before hosting, storage, or other overhead. These figures also don't assume prompt caching on reused context, which would lower the numbers further once implemented. API pricing moves quickly across providers, so these are worth re-checking against current published rates before finalizing the pricing page.

*(The Phase −1 paid tier, $9/mo for up to 100 generations/month, holds ~53% gross margin at full usage using this same per-post cost — see §1.2.)*

## Notes & Caveats

Pricing and feature details for competitors reflect what each company publishes on its own site as of August 2026 and are subject to change. Funding/valuation figures cited for Holo in earlier research came from third-party review sites, not a primary source, and should be treated as unverified. Holo's lack of confirmed OAuth publishing is inferred from its own marketing language ("Download & publish") and the absence of publishing/integration language in its public docs — worth confirming directly before treating as certain.
