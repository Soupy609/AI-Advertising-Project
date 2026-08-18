import { NextRequest, NextResponse } from "next/server";
import { generateConcept } from "@/lib/ai/generateConcept";
import { generateBaseImage } from "@/lib/ai/generateImage";
import { fetchWebsiteContext } from "@/lib/ai/fetchWebsiteContext";
import { saveConcept } from "@/lib/conceptStore";
import { SESSION_COOKIE, verifySessionCookieValue } from "@/lib/usage/session";
import { getUsageStatus, recordGeneration } from "@/lib/usage/usageStore";
import {
  getRequestIp,
  hasUsedAnonymousGeneration,
  recordAnonymousGeneration,
} from "@/lib/usage/anonymousLimit";

export async function POST(req: NextRequest) {
  let body: { description?: string; websiteUrl?: string; useWebsiteStyle?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const description = body.description?.trim();
  if (!description) {
    return NextResponse.json({ error: "description is required" }, { status: 400 });
  }

  const email = verifySessionCookieValue(req.cookies.get(SESSION_COOKIE)?.value);
  let usageAfter;

  if (!email) {
    // No account — allow exactly one anonymous generation (§7: "a user
    // with no account can generate at least one ad"), then require sign-in.
    const ip = getRequestIp(req.headers);
    if (await hasUsedAnonymousGeneration(ip)) {
      return NextResponse.json(
        {
          error: "You've used your free trial generation. Sign in with your email to keep going (5 free/month).",
          requiresSignIn: true,
        },
        { status: 401 }
      );
    }
  } else {
    const usage = await getUsageStatus(email);
    if (usage.remaining <= 0) {
      return NextResponse.json(
        {
          error: usage.isPaid
            ? "You've used all 100 generations for this billing period."
            : "You've used all 5 free generations this month. Upgrade for 100/month.",
          usage,
        },
        { status: 402 }
      );
    }
  }

  try {
    const websiteUrl = body.websiteUrl?.trim();
    const siteInfo = websiteUrl
      ? await fetchWebsiteContext(websiteUrl, { includeVisual: Boolean(body.useWebsiteStyle) })
      : null;

    const concept = await generateConcept({ description, siteContext: siteInfo?.textContext ?? null });

    const visualStyle =
      body.useWebsiteStyle && siteInfo ? { colors: siteInfo.colors, imageUrl: siteInfo.imageUrl } : null;
    const baseImage = await generateBaseImage(concept.imagePrompt, visualStyle);

    const conceptId = await saveConcept(concept, baseImage);

    // Record usage only after a successful generation — a failed call
    // (bad API key, model error, etc.) must not burn someone's quota.
    if (email) {
      try {
        usageAfter = await recordGeneration(email);
      } catch {
        // Rare race (limit hit between check and record) — the concept is
        // already generated at this point, so still return it; the next
        // attempt will be blocked.
        usageAfter = await getUsageStatus(email);
      }
    } else {
      await recordAnonymousGeneration(getRequestIp(req.headers));
    }

    return NextResponse.json({
      conceptId,
      headline: concept.headline,
      body: concept.body,
      cta: concept.cta,
      hashtags: concept.hashtags,
      imageUrl: `/api/image/${conceptId}`,
      usage: usageAfter ?? null,
    });
  } catch (err) {
    console.error("generate failed", err);
    return NextResponse.json({ error: "Failed to generate ad concept" }, { status: 500 });
  }
}
