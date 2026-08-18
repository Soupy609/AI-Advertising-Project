import { NextRequest, NextResponse } from "next/server";
import { reformatForPlatform } from "@/lib/ai/reformatForPlatform";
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
  if (!conceptId || !platform) {
    return NextResponse.json({ error: "conceptId and platform are required" }, { status: 400 });
  }
  if (!isPlatform(platform)) {
    return NextResponse.json({ error: `Unknown platform: ${platform}` }, { status: 400 });
  }

  const stored = await getConcept(conceptId);
  if (!stored) {
    return NextResponse.json(
      { error: "Concept not found or expired. Generate a new ad." },
      { status: 404 }
    );
  }

  try {
    const { caption } = await reformatForPlatform(stored.concept, platform);
    return NextResponse.json({
      caption,
      imageDownloadUrl: `/api/image/${conceptId}?platform=${platform}&download=1`,
    });
  } catch (err) {
    console.error("reformat failed", err);
    return NextResponse.json({ error: "Failed to reformat caption" }, { status: 500 });
  }
}
