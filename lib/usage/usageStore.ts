import { promises as fs } from "fs";
import path from "path";
import type { UsageStatus } from "./types";

/**
 * Real usage tracking for §6 — free tier: 5 generations/month, no card
 * required. Paid tier: 100/month via Stripe (see lib/usage/billing.ts).
 *
 * Deliberately NOT a real database — per CLAUDE.md, "no database required
 * for Phase −1 MVP." This is a flat JSON file on disk, enough to
 * demonstrate/validate the gating flow locally and on a single-instance
 * deployment. If this needs to survive a multi-instance deployment or real
 * concurrency, swap this for a hosted KV/Postgres row per user — the
 * function signatures below shouldn't need to change.
 */

const DATA_DIR = path.join(process.cwd(), "data");
const USAGE_FILE = path.join(DATA_DIR, "usage.json");

export const FREE_TIER_LIMIT = 5;
export const PAID_TIER_LIMIT = 100;

interface UsageRecord {
  monthKey: string;
  count: number;
  isPaid: boolean;
}

type UsageData = Record<string, UsageRecord>;

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function readData(): Promise<UsageData> {
  try {
    const raw = await fs.readFile(USAGE_FILE, "utf-8");
    return JSON.parse(raw) as UsageData;
  } catch {
    return {};
  }
}

async function writeData(data: UsageData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(USAGE_FILE, JSON.stringify(data, null, 2), "utf-8");
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toStatus(record: UsageRecord | undefined): UsageStatus {
  const isPaid = record?.isPaid ?? false;
  const limit = isPaid ? PAID_TIER_LIMIT : FREE_TIER_LIMIT;
  const count = record && record.monthKey === currentMonthKey() ? record.count : 0;
  return { count, limit, remaining: Math.max(0, limit - count), isPaid };
}

export async function getUsageStatus(email: string): Promise<UsageStatus> {
  const data = await readData();
  return toStatus(data[normalizeEmail(email)]);
}

/**
 * Increment usage for this month. Returns the resulting status. Throws if
 * the user is already at their limit — callers should check
 * getUsageStatus first to avoid the exception path in the common case,
 * but this guards the race either way.
 */
export async function recordGeneration(email: string): Promise<UsageStatus> {
  const key = normalizeEmail(email);
  const data = await readData();
  const monthKey = currentMonthKey();
  const existing = data[key];
  const isPaid = existing?.isPaid ?? false;
  const limit = isPaid ? PAID_TIER_LIMIT : FREE_TIER_LIMIT;
  const currentCount = existing && existing.monthKey === monthKey ? existing.count : 0;

  if (currentCount >= limit) {
    const status = toStatus(existing);
    const err = new Error("Usage limit reached for this billing period.") as Error & {
      status: UsageStatus;
    };
    err.status = status;
    throw err;
  }

  data[key] = { monthKey, count: currentCount + 1, isPaid };
  await writeData(data);
  return toStatus(data[key]);
}

export async function setPaidStatus(email: string, isPaid: boolean): Promise<void> {
  const key = normalizeEmail(email);
  const data = await readData();
  const monthKey = currentMonthKey();
  const existing = data[key];
  const count = existing && existing.monthKey === monthKey ? existing.count : 0;
  data[key] = { monthKey, count, isPaid };
  await writeData(data);
}
