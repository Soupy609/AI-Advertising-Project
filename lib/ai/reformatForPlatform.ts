import { PLATFORM_SPECS, type Platform } from "../formatting/platform-specs";
import { REFORMAT_MODEL, getAnthropicClient } from "./clients";
import { sanitizePlainText, type AdConcept } from "./generateConcept";

const TOOL_NAME = "reformat_caption";

// One call per platform selection. Kept as its own module for the same
// reuse reason as generateConcept.ts — see docs/phase-minus-1-scope.md §4.2.
export async function reformatForPlatform(
  concept: AdConcept,
  platform: Platform
): Promise<{ caption: string }> {
  const client = getAnthropicClient();
  const spec = PLATFORM_SPECS[platform];

  const prompt = [
    `Adapt the following ad concept into a ready-to-post caption for ${spec.label}.`,
    "",
    `Headline: ${concept.headline}`,
    `Body: ${concept.body}`,
    `CTA: ${concept.cta}`,
    `Suggested hashtags: ${concept.hashtags.join(" ")}`,
    "",
    `Platform caption hard limit: ${spec.captionMaxChars} characters.`,
    `Engagement sweet spot: ${spec.sweetSpot}.`,
    "",
    `Hashtag/tag style for ${spec.label} — follow this exactly, it varies significantly by platform: ${spec.hashtagGuidance}`,
    "",
    "Produce a single finished caption string, ready to paste directly into the platform's post composer — plain text only, no markdown. Aim for the engagement sweet spot length, not just under the hard limit. The hashtag/tag style above is a hard requirement, not a suggestion — two platforms should never end up with the same hashtag block shape.",
  ].join("\n");

  const message = await client.messages.create({
    model: REFORMAT_MODEL,
    max_tokens: 512,
    tools: [
      {
        name: TOOL_NAME,
        description: "Return the finished, platform-adapted caption.",
        input_schema: {
          type: "object",
          properties: {
            caption: {
              type: "string",
              description: "The full caption, plain text, ready to paste in as-is.",
            },
          },
          required: ["caption"],
        },
      },
    ],
    tool_choice: { type: "tool", name: TOOL_NAME },
    messages: [{ role: "user", content: prompt }],
  });

  const toolUse = message.content.find((block) => block.type === "tool_use");
  if (!toolUse || toolUse.type !== "tool_use") {
    throw new Error("Model did not return a reformatted caption");
  }

  const raw = toolUse.input as Record<string, unknown>;
  return { caption: sanitizePlainText(String(raw.caption ?? "")) };
}
