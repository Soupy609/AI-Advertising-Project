import { createHmac, timingSafeEqual } from "crypto";

/**
 * Deliberately minimal "login" for §6: the user types their email, we set
 * a signed cookie holding it, and that's the session. No password, no
 * verification email. This is intentionally lightweight for a
 * validation-phase product where the only thing gated is a free-tier
 * generation count, not sensitive data — don't carry this pattern forward
 * past Phase −1 without adding real verification.
 */

export const SESSION_COOKIE = "adgen_session";

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    // Dev-only fallback so the app still runs without extra setup; every
    // restart invalidates existing sessions when this path is hit. Set
    // SESSION_SECRET in .env.local for anything beyond local dev.
    return "dev-only-insecure-secret-set-SESSION_SECRET-env-var";
  }
  return secret;
}

function sign(value: string): string {
  return createHmac("sha256", getSecret()).update(value).digest("hex");
}

export function createSessionCookieValue(email: string): string {
  const payload = Buffer.from(email, "utf-8").toString("base64url");
  const signature = sign(payload);
  return `${payload}.${signature}`;
}

export function verifySessionCookieValue(cookieValue: string | undefined): string | null {
  if (!cookieValue) return null;
  const [payload, signature] = cookieValue.split(".");
  if (!payload || !signature) return null;

  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    return Buffer.from(payload, "base64url").toString("utf-8");
  } catch {
    return null;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}
