import { CORE_GENERATION_MODEL, getAnthropicClient } from "./clients";

export interface AdConcept {
  headline: string;
  body: string;
  cta: string;
  hashtags: string[];
  imagePrompt: string;
}

const TOOL_NAME = "generate_ad_concept";

// One call per "Generate ad" click. Kept as its own module (not inlined into
// an API route) because Phase 0's OAuth-connected "Publish" flow calls this
// same function from a different entry point — see
// docs/phase-minus-1-scope.md §4.1.
export async function generateConcept(input: {
  description: string;
  siteContext?: string | null;
}): Promise<AdConcept> {
  const client = getAnthropicClient();

  const prompt = buildPrompt(input.description, input.siteContext);

  const message = await client.messages.create({
    model: CORE_GENERATION_MODEL,
    max_tokens: 1024,
    tools: [
      {
        name: TOOL_NAME,
        description: "Return a single, structured social ad concept.",
        input_schema: {
          type: "object",
          properties: {
            headline: {
              type: "string",
              description: "A short, punchy headline for the ad (under ~10 words).",
            },
            body: {
              type: "string",
              description:
                "The core ad body copy, platform-neutral. Plain text only — no markdown, no asterisks, no hashtags inline.",
            },
            cta: {
              type: "string",
              description: "A short call-to-action phrase, e.g. 'Shop now' or 'Book a free call'.",
            },
            hashtags: {
              type: "array",
              items: { type: "string" },
              minItems: 3,
              maxItems: 5,
              description: "3-5 relevant hashtags, each including the leading '#', no spaces.",
            },
            imagePrompt: {
              type: "string",
              description:
                "A detailed prompt for an image generation model to create the accompanying ad visual. Describe subject, composition, lighting, and mood. Do not include any text/words to render in the image.",
            },
          },
          required: ["headline", "body", "cta", "hashtags", "imagePrompt"],
        },
      },
    ],
    tool_choice: { type: "tool", name: TOOL_NAME },
    messages: [{ role: "user", content: prompt }],
  });

  const toolUse = message.content.find((block) => block.type === "tool_use");
  if (!toolUse || toolUse.type !== "tool_use") {
    throw new Error("Model did not return a structured ad concept");
  }

  const raw = toolUse.input as Record<string, unknown>;
  return {
    headline: sanitizePlainText(String(raw.headline ?? "")),
    body: sanitizePlainText(String(raw.body ?? "")),
    cta: sanitizePlainText(String(raw.cta ?? "")),
    hashtags: normalizeHashtags(raw.hashtags),
    imagePrompt: sanitizePlainText(String(raw.imagePrompt ?? "")),
  };
}

// The model's tool-call output isn't guaranteed to match the declared
// input_schema exactly — in practice `hashtags` sometimes comes back as a
// single space/comma-separated string instead of an array (more likely to
// happen when extra site-context text is in the prompt). Normalize instead
// of assuming the schema held, so a shape mismatch degrades to a shorter
// hashtag list rather than crashing the request.
function normalizeHashtags(value: unknown): string[] {
  const items = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[\s,]+/)
      : [];

  return items.map((h) => sanitizePlainText(String(h))).filter(Boolean);
}

function buildPrompt(description: string, siteContext?: string | null): string {
  const parts = [
    "You are an expert social media ad copywriter. Generate one on-brand ad concept for the following business/offer.",
    "",
    `Advertiser's description: ${description}`,
  ];

  if (siteContext) {
    parts.push(
      "",
      "Additional context extracted from the advertiser's website (use for tone/voice and factual details, but don't quote it verbatim):",
      siteContext
    );
  }

  parts.push(
    "",
    "Write body copy that works as a starting point across multiple social platforms — it will be reformatted per platform afterward, so keep it clear and platform-neutral rather than tailored to one specific platform's quirks."
  );

  return parts.join("\n");
}

// Defensive strip in case the model still emits markdown artifacts —
// "Copy text" must produce clean plain text per phase-minus-1-scope.md §7.
export function sanitizePlainText(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/`([^`]*)`/g, "$1")
    .trim();
}
