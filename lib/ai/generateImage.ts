import { toFile } from "openai";
import { IMAGE_MODEL, getOpenAIClient } from "./clients";
import { fetchReferenceImage, type ReferenceImage } from "./fetchReferenceImage";

// Base canvas: the tallest portrait size the API offers, so every platform
// crop in lib/formatting/platform-specs.ts (the tallest being TikTok's
// 1080x1920 9:16 cover) can be produced by cropping down rather than
// regenerating per platform, per docs/phase-minus-1-scope.md §4.3. The API
// doesn't expose an exact 1080x1920 canvas, so 1024x1536 (2:3) is the
// closest supported portrait size — sharp handles the final crop/resize to
// each platform's exact pixel dimensions in the /api/image route.
const BASE_WIDTH = 1024;
const BASE_HEIGHT = 1536;

export async function generateAdImage(prompt: string): Promise<Buffer> {
  const client = getOpenAIClient();

  const result = await client.images.generate({
    model: IMAGE_MODEL,
    prompt,
    size: `${BASE_WIDTH}x${BASE_HEIGHT}` as "1024x1536",
    quality: "medium",
    n: 1,
  });

  const b64 = result.data?.[0]?.b64_json;
  if (!b64) {
    throw new Error("Image generation did not return image data");
  }

  return Buffer.from(b64, "base64");
}

// Style-guided variant for the "use website's visual style" option: passes
// a real image pulled from the advertiser's site into GPT Image 1.5's edit
// endpoint (which accepts reference image input for style/composition
// guidance, not just masked in-place edits) alongside the ad concept's
// prompt, so the result leans on the brand's actual look instead of a
// generic AI image. Callers should catch failures and fall back to
// generateAdImage — this reference-image path is inherently more failure
// prone (fetch + a different API call shape) than plain text-to-image.
export async function generateAdImageWithStyleReference(
  prompt: string,
  reference: ReferenceImage,
  colors: string[]
): Promise<Buffer> {
  const client = getOpenAIClient();

  const extension = reference.mimeType.split("/")[1]?.split("+")[0] || "png";
  const referenceFile = await toFile(reference.buffer, `reference.${extension}`, {
    type: reference.mimeType,
  });

  const colorNote = colors.length
    ? ` Match the color palette (${colors.join(", ")}) and overall visual style of the attached reference image — treat it as brand style guidance, not something to copy directly. Compose a new, original scene.`
    : " Match the overall visual style of the attached reference image — treat it as brand style guidance, not something to copy directly. Compose a new, original scene.";

  const result = await client.images.edit({
    model: IMAGE_MODEL,
    image: referenceFile,
    prompt: `${prompt}${colorNote}`,
    size: `${BASE_WIDTH}x${BASE_HEIGHT}` as "1024x1536",
    quality: "medium",
    n: 1,
  });

  const b64 = result.data?.[0]?.b64_json;
  if (!b64) {
    throw new Error("Styled image generation did not return image data");
  }

  return Buffer.from(b64, "base64");
}

export interface VisualStyle {
  colors: string[];
  imageUrl: string | null;
}

// Single entry point the API route calls for the base image, regardless of
// whether the "use website's visual style" checkbox was on. Every step here
// degrades rather than fails: no visual style -> plain text-to-image; a
// reference image URL that fails to download -> colors-only prompt nudge;
// the images.edit call itself failing -> falls back to plain generateAdImage
// so a flaky reference-image path never breaks the whole "Generate ad" click.
export async function generateBaseImage(
  imagePrompt: string,
  visualStyle: VisualStyle | null
): Promise<Buffer> {
  if (!visualStyle) {
    return generateAdImage(imagePrompt);
  }

  if (visualStyle.imageUrl) {
    const reference = await fetchReferenceImage(visualStyle.imageUrl);
    if (reference) {
      try {
        return await generateAdImageWithStyleReference(imagePrompt, reference, visualStyle.colors);
      } catch (err) {
        console.error("Styled image generation failed, falling back to text-only", err);
      }
    }
  }

  const promptWithColors = visualStyle.colors.length
    ? `${imagePrompt} Use a color palette similar to: ${visualStyle.colors.join(", ")}.`
    : imagePrompt;
  return generateAdImage(promptWithColors);
}
