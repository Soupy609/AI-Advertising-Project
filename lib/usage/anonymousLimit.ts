/**
 * §7 acceptance criteria: "A user with no account can generate at least
 * one ad." This is the anonymous, pre-signin allowance — exactly ONE
 * generation per IP, in-memory only, so someone can try the tool before
 * being asked to type in an email. Once they sign in (see session.ts),
 * every generation after that (including their first anonymous one, if
 * any) counts against the real per-email monthly quota in usageStore.ts.
 *
 * This intentionally replaces the old lib/rateLimit.ts placeholder, which
 * tried to gate the *entire* 5/month free tier by IP — that job now
 * belongs to usageStore.ts once a real email session exists. IP-based
 * limiting is coarse (VPNs, shared IPs, restarts all reset it) and isn't
 * meant to be robust; it just needs to satisfy "try it once before
 * signing up," not enforce the real quota.
 */

const hits = new Set<string>();

export function hasUsedAnonymousGeneration(ip: string): boolean {
  return hits.has(ip);
}

export function recordAnonymousGeneration(ip: string): void {
  hits.add(ip);
}

export function getRequestIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
