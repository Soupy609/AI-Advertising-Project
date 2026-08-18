/**
 * Client-safe types, split out from usageStore.ts (which imports Node's
 * `fs` and can't be imported from a "use client" component).
 */
export interface UsageStatus {
  count: number;
  limit: number;
  remaining: number;
  isPaid: boolean;
}
