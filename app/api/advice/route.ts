import { NextRequest, NextResponse } from "next/server";
import { generateAdvice } from "@/lib/ai/generateAdvice";
import { getConcept } from "@/lib/conceptStore";
import { isPlatform } from "@/lib/formatting/platform-specs";

export async function POST(req: NextRequest) {
  let body: { conceptId?: string; platform?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { conceptId, platform } = body;
  if (!conceptId) {
    return NextResponse.json({ error: "conceptId is required" }, { status: 400 });
  }
  if (platform && !isPlatform(platform)) {
    return NextResponse.json({ error: `Unknown platform: ${platform}` }, { status: 400 });
  }
  const validPlatform = platform && isPlatform(platform) ? platform : null;

  const stored = await getConcept(conceptId);
  if (!stored) {
    return NextResponse.json(
      { error: "Concept not found or expired. Generate a new ad." },
      { status: 404 }
    );
  }

  try {
    const { tips } = await generateAdvice(stored.concept, validPlatform);
    return NextResponse.json({ tips });
  } catch (err) {
    console.error("advice failed", err);
    return NextResponse.json({ error: "Failed to generate advertising tips" }, { status: 500 });
  }
}
