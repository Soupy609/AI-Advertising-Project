import type { AdConcept } from "./ai/generateConcept";
import { kvGet, kvSet } from "./storage/kv";

// Short-TTL store for a generated concept, backed by lib/storage/kv.ts. Per
// docs/phase-minus-1-scope.md §5, conceptId is explicitly allowed to be
// "an in-memory/short-TTL reference" rather than a persistent database row,
// since nothing here is meant to be saved (§3). Locally this is in-memory;
// on Vercel with a Supabase integration attached it's shared across
// serverless instances, which the plain in-memory version was not — see
// lib/storage/kv.ts for why that matters.

interface StoredConceptJSON {
  concept: AdConcept;
  baseImageBase64: string;
  createdAt: number;
}

export interface StoredConcept {
  concept: AdConcept;
  baseImage: Buffer;
  createdAt: number;
}

const TTL_SECONDS = 30 * 60; // 30 minutes
const keyFor = (id: string) => `concept:${id}`;

export async function saveConcept(concept: AdConcept, baseImage: Buffer): Promise<string> {
  const id = crypto.randomUUID();
  const payload: StoredConceptJSON = {
    concept,
    baseImageBase64: baseImage.toString("base64"),
    createdAt: Date.now(),
  };
  await kvSet(keyFor(id), payload, TTL_SECONDS);
  return id;
}

export async function getConcept(id: string): Promise<StoredConcept | undefined> {
  const entry = await kvGet<StoredConceptJSON>(keyFor(id));
  if (!entry) return undefined;
  return {
    concept: entry.concept,
    baseImage: Buffer.from(entry.baseImageBase64, "base64"),
    createdAt: entry.createdAt,
  };
}
