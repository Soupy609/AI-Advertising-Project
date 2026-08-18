// Best-effort, one-shot website read for extra brand context. Per
// docs/phase-minus-1-scope.md §3, this is NOT persisted anywhere — it lives
// only for the duration of a single /api/generate request. If the fetch
// fails or the page is unreadable, callers should fall back to generating
// from the text description alone rather than blocking generation.
//
// Fetches the page once and derives three things from the same HTML:
// - textContext: readable copy for the core generation prompt (unchanged
//   behavior from before this file grew visual extraction)
// - colors: best-effort brand color guesses, for the optional "use
//   website's visual style" image feature
// - imageUrl: a candidate reference image (og:image/twitter:image) for that
//   same feature

const FETCH_TIMEOUT_MS = 8000;
const STYLESHEET_FETCH_TIMEOUT_MS = 4000;
const MAX_STYLESHEETS = 2;
const MAX_STYLESHEET_BYTES = 500 * 1024;
const MAX_SUMMARY_CHARS = 3000;
const MAX_COLORS = 4;
const MIN_INLINE_COLORS_BEFORE_STYLESHEET_FETCH = 2;

export interface WebsiteContext {
  textContext: string | null;
  colors: string[];
  imageUrl: string | null;
}

// `includeVisual` gates the extra network cost of fetching linked
// stylesheets to find real brand colors (most modern sites keep their
// palette in external CSS, not inline — see extractInlineColors). Callers
// should only pass true when the "use website's visual style" option is
// actually on, since that's the only path that uses `colors`.
export async function fetchWebsiteContext(
  rawUrl: string,
  options: { includeVisual?: boolean } = {}
): Promise<WebsiteContext | null> {
  const url = parseUrl(rawUrl);
  if (!url) return null;

  const html = await fetchHtml(url);
  if (!html) return null;

  const textContext = extractReadableText(html);
  const colors = options.includeVisual ? await extractColors(html, url) : [];

  return {
    textContext: textContext && textContext.length >= 40 ? textContext.slice(0, MAX_SUMMARY_CHARS) : null,
    colors,
    imageUrl: extractPrimaryImageUrl(html, url),
  };
}

function parseUrl(rawUrl: string): URL | null {
  try {
    return new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`);
  } catch {
    return null;
  }
}

async function fetchHtml(url: URL): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; SocialAdGeneratorBot/0.1)",
      },
    });
    if (!res.ok) return null;

    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("html")) return null;

    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function extractReadableText(html: string): string {
  const withoutNoise = stripNonContentTags(html);

  const titleMatch = withoutNoise.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch = withoutNoise.match(
    /<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i
  );

  const bodyText = withoutNoise
    .replace(/<\/(p|div|li|h[1-6]|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();

  const parts = [
    titleMatch ? `Title: ${decodeEntities(titleMatch[1]).trim()}` : "",
    descMatch ? `Description: ${decodeEntities(descMatch[1]).trim()}` : "",
    bodyText,
  ].filter(Boolean);

  return parts.join("\n\n");
}

// Best-effort brand color guess: no rendered CSSOM to inspect server-side.
// Most modern sites (Next.js/React builds especially) keep their actual
// palette in externally-bundled CSS rather than inline <style> blocks or
// style="" attributes, so an inline-only scan usually comes back empty —
// confirmed empirically against a few real sites during development.
// When the inline scan is sparse, this follows a couple of the page's own
// <link rel="stylesheet"> tags and scans those too. Still a heuristic, not
// real palette extraction — good enough to nudge image generation toward
// the site's actual colors rather than a generic look.
async function extractColors(html: string, baseUrl: URL): Promise<string[]> {
  const counts = new Map<string, number>();

  const themeColorMatch = html.match(
    /<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-fA-F]{3,6})["']/i
  );
  if (themeColorMatch) {
    counts.set(normalizeHex(themeColorMatch[1]), 1000);
  }

  tallyColors(counts, extractInlineColorSource(html));

  if (counts.size < MIN_INLINE_COLORS_BEFORE_STYLESHEET_FETCH) {
    const stylesheetCss = await fetchLinkedStylesheets(html, baseUrl);
    tallyColors(counts, stylesheetCss);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_COLORS)
    .map(([hex]) => hex);
}

function extractInlineColorSource(html: string): string {
  const styleBlocks = html.match(/<style[\s\S]*?<\/style>/gi) ?? [];
  const inlineStyles = html.match(/style=["'][^"']*["']/gi) ?? [];
  return [...styleBlocks, ...inlineStyles].join(" ");
}

function tallyColors(counts: Map<string, number>, source: string): void {
  const hexMatches = source.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) ?? [];
  for (const raw of hexMatches) {
    const hex = normalizeHex(raw);
    if (isExcludedColor(hex)) continue;
    counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
}

async function fetchLinkedStylesheets(html: string, baseUrl: URL): Promise<string> {
  const linkTags = html.match(/<link[^>]+rel=["'][^"']*stylesheet[^"']*["'][^>]*>/gi) ?? [];
  const hrefs = linkTags
    .map((tag) => tag.match(/href=["']([^"']+)["']/i)?.[1])
    .filter((href): href is string => Boolean(href))
    .slice(0, MAX_STYLESHEETS);

  const results = await Promise.all(hrefs.map((href) => fetchStylesheet(href, baseUrl)));
  return results.filter(Boolean).join(" ");
}

async function fetchStylesheet(href: string, baseUrl: URL): Promise<string> {
  let url: string;
  try {
    url = new URL(href, baseUrl).toString();
  } catch {
    return "";
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), STYLESHEET_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return "";
    const text = await res.text();
    return text.slice(0, MAX_STYLESHEET_BYTES);
  } catch {
    return "";
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeHex(hex: string): string {
  const value = hex.toLowerCase();
  if (value.length === 4) {
    // #abc -> #aabbcc
    return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`;
  }
  return value;
}

// Skip near-black/near-white/pure grey — almost always text or background
// neutrals, not a brand accent color.
function isExcludedColor(hex: string): boolean {
  if (hex === "#000000" || hex === "#ffffff") return true;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const isGreyscale = max - min < 8;
  const isNearBlack = max < 24;
  const isNearWhite = min > 231;
  return isGreyscale && (isNearBlack || isNearWhite);
}

function extractPrimaryImageUrl(html: string, baseUrl: URL): string | null {
  const ogMatch =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  const twitterMatch =
    html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i);

  const candidate = ogMatch?.[1] ?? twitterMatch?.[1];
  if (!candidate) return null;

  try {
    return new URL(decodeEntities(candidate), baseUrl).toString();
  } catch {
    return null;
  }
}

function stripNonContentTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
}

function decodeEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
