import type { AdConcept } from "./ai/generateConcept";

// In-memory, short-TTL store for a generated concept. Per
// docs/phase-minus-1-scope.md §5, conceptId is explicitly allowed to be
// "an in-memory/short-TTL reference" rather than a persistent database row,
// since nothing here is meant to be saved (§3). This module-level Map
// survives across requests within one server process, which is sufficient
// for Phase -1 (single dev/Vercel Node instance) — it is not durable across
// process restarts or multiple serverless instances, and that's fine here.

interface StoredConcept {
  concept: AdConcept;
  baseImage: Buffer;
  createdAt: number;
}

const TTL_MS = 30 * 60 * 1000; // 30 minutes

// Next.js bundles each API route (app/api/.../route.ts) as its own module
// graph, so a plain `new Map()` at module scope ends up duplicated — one
// instance per route bundle — instead of shared, and /api/generate's writes
// become invisible to /api/image's reads. Pinning the Map to `globalThis`
// keys it to the single shared Node.js process instead of any one bundle's
// module closure, so every route sees the same store.
const globalForStore = globalThis as unknown as {
  __conceptStore?: Map<string, StoredConcept>;
};
const store = globalForStore.__conceptStore ?? new Map<string, StoredConcept>();
globalForStore.__conceptStore = store;

export function saveConcept(concept: AdConcept, baseImage: Buffer): string {
  sweepExpired();
  const id = crypto.randomUUID();
  store.set(id, { concept, baseImage, createdAt: Date.now() });
  return id;
}

export function getConcept(id: string): StoredConcept | undefined {
  const entry = store.get(id);
  if (!entry) return undefined;
  if (Date.now() - entry.createdAt > TTL_MS) {
    store.delete(id);
    return undefined;
  }
  return entry;
}

function sweepExpired() {
  const now = Date.now();
  for (const [id, entry] of store) {
    if (now - entry.createdAt > TTL_MS) {
      store.delete(id);
    }
  }
}
