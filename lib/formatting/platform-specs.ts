// Per-platform formatting rules. Data, not component logic — Phase 0's queue
// worker reuses this table unchanged, per docs/phase-minus-1-scope.md §2.
//
// Figures are current as of August 2026 secondary research; spot-check
// against each platform's current help docs before treating as permanent.

export type Platform =
  | "instagram"
  | "facebook"
  | "linkedin"
  | "x"
  | "tiktok"
  | "pinterest";

export interface PlatformSpec {
  id: Platform;
  label: string;
  captionMaxChars: number;
  sweetSpot: string;
  hashtagGuidance: string;
  image: {
    width: number;
    height: number;
    ratioLabel: string;
  };
}

export const PLATFORM_SPECS: Record<Platform, PlatformSpec> = {
  instagram: {
    id: "instagram",
    label: "Instagram",
    captionMaxChars: 2200,
    sweetSpot: "~125-150 characters before the \"...more\" truncation",
    hashtagGuidance:
      "Use 3-5 '#hashtag'-style tags, grouped together in a block at the very end of the caption, after the main copy.",
    image: { width: 1080, height: 1350, ratioLabel: "4:5 portrait" },
  },
  facebook: {
    id: "facebook",
    label: "Facebook",
    captionMaxChars: 63206,
    sweetSpot: "40-80 characters",
    hashtagGuidance:
      "Do not add a hashtag block. Use at most 1 hashtag, only if it reads naturally inline — most strong Facebook posts use zero hashtags.",
    image: { width: 1200, height: 630, ratioLabel: "1.91:1" },
  },
  linkedin: {
    id: "linkedin",
    label: "LinkedIn",
    captionMaxChars: 3000,
    sweetSpot: "1,300-2,000 characters (long-form outperforms here)",
    hashtagGuidance:
      "Do not add a hashtag block. Use 0-2 professional '#Hashtag' topic tags at most, worked into the final line of the post — never a grouped list. Many strong LinkedIn posts use zero hashtags.",
    image: { width: 1200, height: 627, ratioLabel: "1.91:1" },
  },
  x: {
    id: "x",
    label: "X (Twitter)",
    captionMaxChars: 280,
    sweetSpot: "71-100 characters",
    hashtagGuidance:
      "Use at most 1-2 hashtags, each a single short word with no punctuation (e.g. '#PotteryATX', not '#pottery-workshop-austin'). Every character competes with the 280-char limit, so omit hashtags entirely if the caption is already near the limit.",
    image: { width: 1200, height: 675, ratioLabel: "16:9" },
  },
  tiktok: {
    id: "tiktok",
    label: "TikTok",
    captionMaxChars: 4000,
    sweetSpot: "150-300 characters",
    hashtagGuidance:
      "Use 3-5 '#hashtag'-style tags mixing one broad/discovery tag (e.g. '#fyp' or a broad category) with niche tags, grouped together at the end of the caption.",
    image: { width: 1080, height: 1920, ratioLabel: "9:16 cover" },
  },
  pinterest: {
    id: "pinterest",
    label: "Pinterest",
    captionMaxChars: 500,
    sweetSpot: "220-232 characters",
    hashtagGuidance:
      "Do not use '#hashtag' formatting or a hashtag block — Pinterest search behaves like a search engine, not hashtag search. Instead, weave 2-3 descriptive, keyword-rich phrases (e.g. 'beginner pottery class Austin') naturally into the caption sentence.",
    image: { width: 1000, height: 1500, ratioLabel: "2:3" },
  },
};

export const PLATFORM_ORDER: Platform[] = [
  "instagram",
  "facebook",
  "linkedin",
  "x",
  "tiktok",
  "pinterest",
];

export function isPlatform(value: string): value is Platform {
  return value in PLATFORM_SPECS;
}
