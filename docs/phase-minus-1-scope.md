# Phase −1 Implementation Spec: Copy-Ready Ad Generator

This is the build-ready scope for the current phase. If you're starting work on this repo, start here.

## Goal

Ship a working web tool where a user can generate one on-brand ad concept, pick a target social platform, and get text + image that are genuinely ready to paste in and post — no editing, resizing, or trimming required. No accounts to connect, no scheduling, no login required to try it (login only needed to track free-tier usage — see §6).

## Non-goals (explicitly out of scope right now)

- No OAuth / social account connections of any kind.
- No direct publishing or scheduling.
- No persisted Brand Profile (no database of brand data — see §3).
- No team accounts, multi-brand support, or approval workflows.
- No image quality selector — medium quality only (see `CLAUDE.md`).
- No native mobile app — responsive web only.

If a task seems to need any of the above, stop and flag it rather than building around it.

## 1. User Flow

1. **Input.** A single form: a text field for "what are you advertising?" (required) and an optional field for a website URL (for extra brand context).
2. **Generate.** User clicks "Generate ad." Backend runs the core generation call (§4.1) and returns one ad concept: `{ headline, body, cta, hashtags[], imageUrl }`.
3. **Platform select.** Once a concept exists, show radio buttons for: Instagram, Facebook, LinkedIn, X, TikTok, Pinterest. Default to none selected — user must pick one.
4. **Reformat.** On selecting a platform, run the reformat call (§4.2) against the platform's spec (§2) and display the adapted text + a cropped preview of the image.
5. **Output actions.** Two buttons: **Copy text** (copies the reformatted caption as plain text to the clipboard) and **Download image** (downloads the image at the exact pixel dimensions for that platform, not just the right aspect ratio).
6. **Switching platforms** should re-run only the reformat step (§4.2), not the core generation — the underlying concept stays the same across platform choices in a single session.

## 2. Platform Formatting Spec

Use this table as data (e.g. `lib/formatting/platform-specs.ts`), not hardcoded per-component logic — Phase 0 will reuse it.

| Platform | Caption max | Engagement sweet spot | Image size / ratio |
|---|---|---|---|
| Instagram (feed) | 2,200 chars | ~125–150 chars (truncates to "…more" after ~125) | 1080×1350 px (4:5 portrait) |
| Facebook | 63,206 chars | 40–80 chars | 1200×630 px (1.91:1) |
| LinkedIn | 3,000 chars | 1,300–2,000 chars (long-form outperforms here) | 1200×627 px (1.91:1) |
| X (Twitter) | 280 chars (standard) | 71–100 chars | 1200×675 px (16:9) |
| TikTok (caption) | 4,000 chars | 150–300 chars | 1080×1920 px (9:16 cover) |
| Pinterest | 500 chars | 220–232 chars | 1000×1500 px (2:3) — typical guidance, verify before launch |

These figures are current as of August 2026 secondary research; spot-check against each platform's current help docs before hardcoding them as permanent.

## 3. "Brand Context" (not a Brand Profile)

If the user supplies a website URL, fetch it server-side once per request and pass a short extracted summary (voice/tone, what the business offers, any obvious visual style cues) into the core generation prompt. This is **not** stored — no database row, no user-editable profile UI. It exists only for the duration of that one generation request. Treat the extraction step as best-effort: if the fetch fails or the site is unreadable, fall back gracefully to generating from the text description alone rather than blocking generation.

## 4. AI Pipeline

### 4.1 Core generation (Claude Sonnet 5)

One call per "Generate ad" click. Input: the user's description, optional site-context summary from §3. Output: a structured ad concept — headline, body copy, CTA, 3–5 suggested hashtags, and an image generation prompt (used to call GPT Image 1.5 separately). Target ~1,500 input tokens / ~400 output tokens as a budgeting baseline (see `docs/product-spec.md` §1.6 for the cost model this feeds).

Keep this as its own named function/module (e.g. `lib/ai/generateConcept.ts`) — don't inline it into an API route handler, since Phase 0 will call this same function from a different entry point (the OAuth-connected "Publish" flow) without duplicating logic.

### 4.2 Platform reformat (Claude Haiku 4.5)

One call per platform selection. Input: the core concept from §4.1 plus the target platform's spec row from §2. Output: adapted caption text (respecting the sweet-spot length, not just the hard max) and hashtag styling appropriate to that platform. Target ~600 input tokens / ~150 output tokens as a budgeting baseline. Keep this as its own function (e.g. `lib/ai/reformatForPlatform.ts`) for the same reuse reason as §4.1.

### 4.3 Image generation (GPT Image 1.5)

One call per "Generate ad" click, at **medium quality**, base canvas large enough to crop down to every platform size in §2 without upscaling (1080×1920 covers the largest need — TikTok's 9:16 cover — so generate at that canvas and crop down for the others). Crop server-side or client-side per platform selection; don't regenerate the image per platform.

## 5. API surface (suggested)

```
POST /api/generate
  body: { description: string, websiteUrl?: string }
  returns: { conceptId: string, headline, body, cta, hashtags[], imageUrl }

POST /api/reformat
  body: { conceptId: string, platform: "instagram" | "facebook" | "linkedin" | "x" | "tiktok" | "pinterest" }
  returns: { caption: string, imageDownloadUrl: string }
```

`conceptId` can be an in-memory/short-TTL reference (e.g., a signed token encoding the concept, or a short-lived cache entry) — no need for a persistent database row for a concept that isn't saved anywhere per §3.

## 6. Accounts & usage tracking

Free tier: 5 generations/month, no card required. Paid tier: $9/month, up to 100 generations/month. This requires *some* lightweight account system (to count usage against a plan) and billing (e.g., Stripe) — but keep it minimal: email-based login, a usage counter, and a Stripe checkout link for the paid tier. Do not build the fuller "Sign up with email or Google" + managed-auth-provider setup described in `technical-plan.md` §2.1 unless it's genuinely no more work than a minimal version — that's sized for the full product, not this validation phase.

## 7. Acceptance criteria

- A user with no account can generate at least one ad (rate-limit or gate further generations behind the free-tier signup, per §6).
- Selecting a different platform after generating updates the caption and image crop without re-running core generation (verify via network tab / logs — should only see one call to §4.1 per "Generate ad" click).
- Copied text is plain text — pasting into a plain-text field (e.g., a bare `<textarea>` or Notes app) shows no markdown syntax (`**`, `#`, etc.).
- Downloaded image matches the exact pixel dimensions in §2 for the selected platform, not just the correct aspect ratio.
- If no website URL is provided, generation still succeeds using the text description alone.
- If the website URL fails to fetch, generation still succeeds (degrades gracefully, doesn't error out).

## 8. What "done" unlocks

Once this ships and gets real user feedback, the next step is Phase 0 — see `docs/technical-plan.md` §2.8. Do not start that work until this phase has shipped and been used by real people; the entire point of this phase is to learn before investing in OAuth.
