// Best-effort download of a candidate brand image (e.g. a site's og:image)
// for the optional "use website's visual style" image generation path.
// Same philosophy as fetchWebsiteContext.ts: any failure returns null and
// the caller falls back rather than blocking generation.

const FETCH_TIMEOUT_MS = 8000;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export interface ReferenceImage {
  buffer: Buffer;
  mimeType: string;
}

export async function fetchReferenceImage(imageUrl: string): Promise<ReferenceImage | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(imageUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; SocialAdGeneratorBot/0.1)",
      },
    });
    if (!res.ok) return null;

    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.startsWith("image/")) return null;

    const contentLength = res.headers.get("content-length");
    if (contentLength && Number(contentLength) > MAX_IMAGE_BYTES) return null;

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_BYTES) return null;

    return {
      buffer: Buffer.from(arrayBuffer),
      mimeType: contentType.split(";")[0].trim(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
