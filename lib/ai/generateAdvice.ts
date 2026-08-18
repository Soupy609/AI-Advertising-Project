import { PLATFORM_SPECS, type Platform } from "../formatting/platform-specs";
import { REFORMAT_MODEL, getAnthropicClient } from "./clients";
import { sanitizePlainText, type AdConcept } from "./generateConcept";

const TOOL_NAME = "generate_advertising_tips";

export type AdviceCategory = "messaging" | "platform_fit" | "general";

export interface AdviceTip {
  category: AdviceCategory;
  text: string;
}

// User-triggered ("Get advertising tips" button), not run automatically
// with every generation — keeps this off the per-generation cost model in
// CLAUDE.md's "Locked decisions" (Sonnet 5 concept + Haiku 4.5 reformat).
// Uses Haiku 4.5 for the same cost reason as reformatForPlatform.ts. Not
// counted against the generation usage quota — same as reformat, since it's
// commentary on an ad the user already generated, not a new one.
export async function generateAdvice(
  concept: AdConcept,
  platform?: Platform | null
): Promise<{ tips: AdviceTip[] }> {
  const client = getAnthropicClient();
  const spec = platform ? PLATFORM_SPECS[platform] : null;

  const prompt = buildPrompt(concept, spec?.label ?? null);

  const message = await client.messages.create({
    model: REFORMAT_MODEL,
    max_tokens: 768,
    tools: [
      {
        name: TOOL_NAME,
        description: "Return a short list of actionable advertising tips for this ad concept.",
        input_schema: {
          type: "object",
          properties: {
            tips: {
              type: "array",
              minItems: 3,
              maxItems: 5,
              items: {
                type: "object",
                properties: {
                  category: {
                    type: "string",
                    enum: ["messaging", "platform_fit", "general"],
                    description:
                      "'messaging' = feedback on this specific headline/body/CTA's clarity and hook. 'platform_fit' = whether the message and format fit the audience/platform. 'general' = a best-practice tip not specific to this ad's wording.",
                  },
                  text: {
                    type: "string",
                    description:
                      "One short, concrete, actionable tip — plain text, 1-2 sentences. Specific to this ad, not generic filler.",
                  },
                },
                required: ["category", "text"],
              },
            },
          },
          required: ["tips"],
        },
      },
    ],
    tool_choice: { type: "tool", name: TOOL_NAME },
    messages: [{ role: "user", content: prompt }],
  });

  const toolUse = message.content.find((block) => block.type === "tool_use");
  if (!toolUse || toolUse.type !== "tool_use") {
    throw new Error("Model did not return advertising tips");
  }

  const raw = toolUse.input as { tips?: unknown };
  return { tips: normalizeTips(raw.tips) };
}

function normalizeTips(value: unknown): AdviceTip[] {
  if (!Array.isArray(value)) return [];
  const validCategories: AdviceCategory[] = ["messaging", "platform_fit", "general"];

  return value
    .map((item): AdviceTip | null => {
      if (typeof item !== "object" || item === null) return null;
      const record = item as Record<string, unknown>;
      const category = validCategories.includes(record.category as AdviceCategory)
        ? (record.category as AdviceCategory)
        : "general";
      const text = sanitizePlainText(String(record.text ?? ""));
      return text ? { category, text } : null;
    })
    .filter((tip): tip is AdviceTip => tip !== null);
}

function buildPrompt(concept: AdConcept, platformLabel: string | null): string {
  const parts = [
    "You are an experienced performance-advertising consultant reviewing a social ad concept a user just generated. Give short, concrete, honest feedback — not generic praise.",
    "",
    `Headline: ${concept.headline}`,
    `Body: ${concept.body}`,
    `CTA: ${concept.cta}`,
    `Hashtags: ${concept.hashtags.join(" ")}`,
  ];

  if (platformLabel) {
    parts.push(
      "",
      `The user has selected ${platformLabel} as the target platform — include at least one tip on how well this specific message/format fits ${platformLabel}'s audience and norms.`
    );
  } else {
    parts.push(
      "",
      "No platform has been selected yet — for the platform_fit tip, suggest which platform(s) this concept seems best suited to and why."
    );
  }

  parts.push(
    "",
    "Return 3-5 tips total, covering a mix of: specific feedback on this ad's messaging/hook/clarity, platform-and-audience fit, and general best-practice advice relevant to this particular ad (e.g. CTA strength, urgency, social proof) — not advice that could apply to literally any ad. Each tip must be short (1-2 sentences), plain text, and immediately actionable."
  );

  return parts.join("\n");
}
