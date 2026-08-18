import { kvGet, kvSet } from "../storage/kv";
import type { UsageStatus } from "./types";

/**
 * Real usage tracking for §6 — free tier: 5 generations/month, no card
 * required. Paid tier: 100/month via Stripe (see lib/usage/billing.ts).
 *
 * Backed by lib/storage/kv.ts rather than a real database, per CLAUDE.md
 * ("no database required for Phase −1 MVP") — but unlike a plain JSON
 * file on disk, this also works once deployed to Vercel: a serverless
 * function's filesystem is ephemeral/read-only outside /tmp, so writing a
 * JSON file wouldn't actually persist between requests there. If this
 * needs to survive real concurrency or richer queries later, swap it for
 * a hosted Postgres row per user — the function signatures below
 * shouldn't need to change.
 */

export const FREE_TIER_LIMIT = 5;
export const PAID_TIER_LIMIT = 100;

interface UsageRecord {
  monthKey: string;
  count: number;
  isPaid: boolean;
}

const keyFor = (email: string) => `usage:${normalizeEmail(email)}`;

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toStatus(record: UsageRecord | null): UsageStatus {
  const isPaid = record?.isPaid ?? false;
  const limit = isPaid ? PAID_TIER_LIMIT : FREE_TIER_LIMIT;
  const count = record && record.monthKey === currentMonthKey() ? record.count : 0;
  return { count, limit, remaining: Math.max(0, limit - count), isPaid };
}

export async function getUsageStatus(email: string): Promise<UsageStatus> {
  const record = await kvGet<UsageRecord>(keyFor(email));
  return toStatus(record);
}

/**
 * Increment usage for this month. Returns the resulting status. Throws if
 * the user is already at their limit — callers should check
 * getUsageStatus first to avoid the exception path in the common case,
 * but this guards the race either way.
 */
export async function recordGeneration(email: string): Promise<UsageStatus> {
  const key = keyFor(email);
  const existing = await kvGet<UsageRecord>(key);
  const monthKey = currentMonthKey();
  const isPaid = existing?.isPaid ?? false;
  const limit = isPaid ? PAID_TIER_LIMIT : FREE_TIER_LIMIT;
  const currentCount = existing && existing.monthKey === monthKey ? existing.count : 0;

  if (currentCount >= limit) {
    const status = toStatus(existing ?? null);
    const err = new Error("Usage limit reached for this billing period.") as Error & {
      status: UsageStatus;
    };
    err.status = status;
    throw err;
  }

  const updated: UsageRecord = { monthKey, count: currentCount + 1, isPaid };
  await kvSet(key, updated);
  return toStatus(updated);
}

export async function setPaidStatus(email: string, isPaid: boolean): Promise<void> {
  const key = keyFor(email);
  const existing = await kvGet<UsageRecord>(key);
  const monthKey = currentMonthKey();
  const count = existing && existing.monthKey === monthKey ? existing.count : 0;
  await kvSet(key, { monthKey, count, isPaid });
}
