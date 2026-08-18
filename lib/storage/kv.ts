import { createClient, SupabaseClient } from "@supabase/supabase-js";

/**
 * Thin storage abstraction so the app can run two ways without any of its
 * callers (conceptStore.ts, anonymousLimit.ts, usageStore.ts) knowing which:
 *
 * - Locally / without a Supabase project attached: an in-process Map. Fine
 *   for one long-running `next dev` process, but does NOT survive a restart
 *   and does NOT share state across multiple serverless instances.
 * - On Vercel with a Supabase integration attached: real shared storage (a
 *   single `kv_store` Postgres table — see the CREATE TABLE statement this
 *   was set up with), so a "generate" request and the "reformat" request
 *   right after it see the same data even if they land on different
 *   serverless instances.
 *
 * Detects which to use by checking for SUPABASE_URL (or
 * NEXT_PUBLIC_SUPABASE_URL) plus SUPABASE_SERVICE_ROLE_KEY — the names the
 * Vercel Supabase marketplace integration set as of when this was written.
 * Verify against your actual Vercel project's env vars if neither matches,
 * since integration naming can change. The service role key is required
 * (not the anon key): this file runs server-side only and needs to bypass
 * Row Level Security to read/write the kv_store table without per-row
 * policies — never expose SUPABASE_SERVICE_ROLE_KEY to the client.
 *
 * Unlike Redis, Postgres has no native per-row TTL. Expiry is enforced at
 * read time (an expired row is treated as a miss and lazily deleted), not
 * by the database evicting it in the background. A row that's written but
 * never read again after it expires (e.g. an anonymous-trial marker for a
 * visitor who never returns) will sit in the table indefinitely rather than
 * being reclaimed automatically. Harmless at Phase -1 volumes; if this ever
 * needs to scale, add a scheduled cleanup (e.g. Supabase's pg_cron) deleting
 * rows where expires_at < now().
 */

const TABLE = "kv_store";

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return { url, key };
  return null;
}

export function isKvConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

let supabaseClient: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!supabaseClient) {
    const config = getSupabaseConfig();
    if (!config) {
      throw new Error(
        "Supabase is not configured (no SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY env vars)."
      );
    }
    supabaseClient = createClient(config.url, config.key, {
      auth: { persistSession: false },
    });
  }
  return supabaseClient;
}

// --- In-memory fallback (local dev only) ---------------------------------

interface MemoryEntry {
  value: unknown;
  expiresAt: number | null;
}

// Pinned to globalThis for the same reason the old conceptStore.ts did:
// Next.js bundles each route as its own module graph, so a plain
// module-scope Map would end up duplicated per route instead of shared.
const globalForMemory = globalThis as unknown as {
  __kvMemoryStore?: Map<string, MemoryEntry>;
};
const memoryStore = globalForMemory.__kvMemoryStore ?? new Map<string, MemoryEntry>();
globalForMemory.__kvMemoryStore = memoryStore;

function memoryGet<T>(key: string): T | null {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt !== null && Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value as T;
}

function memorySet(key: string, value: unknown, ttlSeconds?: number): void {
  memoryStore.set(key, {
    value,
    expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
  });
}

function memoryDelete(key: string): void {
  memoryStore.delete(key);
}

// --- Public API ------------------------------------------------------------

export async function kvGet<T>(key: string): Promise<T | null> {
  if (isKvConfigured()) {
    const { data, error } = await getSupabase()
      .from(TABLE)
      .select("value, expires_at")
      .eq("key", key)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) {
      // Postgres won't evict this on its own — reclaim it now that we know
      // it's stale rather than leaving that to a background job.
      await getSupabase().from(TABLE).delete().eq("key", key);
      return null;
    }
    return data.value as T;
  }
  return memoryGet<T>(key);
}

export async function kvSet(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
  if (isKvConfigured()) {
    const expiresAt = ttlSeconds ? new Date(Date.now() + ttlSeconds * 1000).toISOString() : null;
    const { error } = await getSupabase()
      .from(TABLE)
      .upsert({ key, value, expires_at: expiresAt }, { onConflict: "key" });
    if (error) throw error;
    return;
  }
  memorySet(key, value, ttlSeconds);
}

export async function kvDelete(key: string): Promise<void> {
  if (isKvConfigured()) {
    const { error } = await getSupabase().from(TABLE).delete().eq("key", key);
    if (error) throw error;
    return;
  }
  memoryDelete(key);
}
