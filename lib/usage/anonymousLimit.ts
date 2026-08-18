import { kvGet, kvSet } from "../storage/kv";

/**
 * §7 acceptance criteria: "A user with no account can generate at least
 * one ad." This is the anonymous, pre-signin allowance — exactly ONE
 * generation per IP, so someone can try the tool before being asked to
 * type in an email. Once they sign in (see session.ts), every generation
 * after that counts against the real per-email monthly quota in
 * usageStore.ts.
 *
 * Backed by lib/storage/kv.ts so this survives across serverless
 * instances on Vercel (an in-memory-only version would let people re-trigger
 * their "one free try" just by landing on a fresh instance). IP-based
 * limiting is still coarse regardless of backend — VPNs and shared IPs can
 * dodge it — but it only needs to satisfy "try it once before signing up,"
 * not enforce the real quota.
 */

const TTL_SECONDS = 365 * 24 * 60 * 60; // ~1 year — effectively permanent, but bounded
const keyFor = (ip: string) => `anon:${ip}`;
// A plain string marker rather than a bare boolean — presence of this exact
// value is all that matters, and a string keeps the check (=== USED_MARKER)
// unambiguous regardless of how the storage backend round-trips the value.
const USED_MARKER = "used";

export async function hasUsedAnonymousGeneration(ip: string): Promise<boolean> {
  return (await kvGet<string>(keyFor(ip))) === USED_MARKER;
}

export async function recordAnonymousGeneration(ip: string): Promise<void> {
  await kvSet(keyFor(ip), USED_MARKER, TTL_SECONDS);
}

export function getRequestIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
