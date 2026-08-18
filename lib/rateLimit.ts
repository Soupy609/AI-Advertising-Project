// Placeholder free-tier gate: 5 generations per IP per rolling 30 days,
// in-memory only. docs/phase-minus-1-scope.md §6 calls for a real
// email-based account + usage counter + Stripe checkout — this is
// intentionally NOT that. It exists only so the "no account required, but
// still gated" acceptance criterion in §7 isn't silently unenforced while
// the real accounts system is built. Resets on server restart and isn't
// shared across serverless instances.

const FREE_TIER_LIMIT = 5;
const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

const hits = new Map<string, number[]>();

export function checkFreeTierLimit(key: string): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const existing = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);

  if (existing.length >= FREE_TIER_LIMIT) {
    hits.set(key, existing);
    return { allowed: false, remaining: 0 };
  }

  existing.push(now);
  hits.set(key, existing);
  return { allowed: true, remaining: FREE_TIER_LIMIT - existing.length };
}
