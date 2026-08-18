import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { getConcept } from "@/lib/conceptStore";
import { PLATFORM_SPECS, isPlatform } from "@/lib/formatting/platform-specs";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ conceptId: string }> }
) {
  const { conceptId } = await params;
  const stored = await getConcept(conceptId);
  if (!stored) {
    return NextResponse.json({ error: "Image not found or expired" }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const platformParam = searchParams.get("platform");
  const download = searchParams.get("download") === "1";

  let outputBuffer: Buffer = stored.baseImage;
  let filename = `${conceptId}.png`;

  if (platformParam) {
    if (!isPlatform(platformParam)) {
      return NextResponse.json({ error: `Unknown platform: ${platformParam}` }, { status: 400 });
    }
    const spec = PLATFORM_SPECS[platformParam];
    outputBuffer = await sharp(stored.baseImage)
      .resize(spec.image.width, spec.image.height, { fit: "cover", position: "attention" })
      .png()
      .toBuffer();
    filename = `${platformParam}-${conceptId}.png`;
  }

  return new NextResponse(new Uint8Array(outputBuffer), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=1800",
      ...(download ? { "Content-Disposition": `attachment; filename="${filename}"` } : {}),
    },
  });
}
