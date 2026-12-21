/**
 * Pruning Void's page cache (the `ISR_CACHE` KV namespace) so it stays under KV's free 1 GB.
 *
 * Void 1.13 keys every cached page by a random id made at build time
 * (`__VOID_ISR_DEPLOYMENT_ID`), writes it with no expiry, and only ever cleans up the
 * current id's keys. Every deploy (each merge to main) so left the last build's pages in
 * KV for good: by 21 Dec 2026, 61 dead copies (12,216 keys) and a $0.50 storage charge.
 * A cached page is only rewritten when a visit finds it stale (a day old), so pages of the
 * current build that nobody has opened in a week are dropped too; they render again on
 * their next visit, from the day in R2 (the aligner's timings are untouched).
 */

/** Void's key shapes (`isrKey`, `hostRegistryKey` in @void/isr's runtime, self-hosted). */
export const PAGE_PREFIX = "__void_direct__/isr/v3/";
export const HOST_PREFIX = "void-isr-hosts/";

export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * KV allows 1,000 operations per invocation (lists and deletes alike); leave room. The first
 * run after a backlog stops at this and the next runs carry on.
 */
export const OPS_PER_RUN = 900;

/** The slice of a Workers KV binding this needs. */
export interface CacheKv {
  list(options: { prefix: string; cursor?: string; limit?: number }): Promise<{
    keys: { name: string; metadata?: unknown }[];
    list_complete: boolean;
    cursor?: string;
  }>;
  delete(key: string): Promise<void>;
}

/** The build id a key belongs to: the path segment after the prefix. */
export function buildIdOf(name: string, prefix: string): string | null {
  if (!name.startsWith(prefix)) return null;
  const id = name.slice(prefix.length).split("/", 1)[0];
  return id || null;
}

/** When Void wrote the page: its metadata's `c`, in ms. */
function writtenAt(metadata: unknown): number | null {
  if (typeof metadata !== "object" || metadata === null) return null;
  const c = (metadata as { c?: unknown }).c;
  return typeof c === "number" && Number.isFinite(c) ? c : null;
}

/**
 * A page goes when another build wrote it, or this build wrote it over a week ago. A page
 * with no write time is kept unless it is another build's.
 */
export function isStalePage(
  name: string,
  metadata: unknown,
  currentId: string,
  now: number,
): boolean {
  const id = buildIdOf(name, PAGE_PREFIX);
  if (id === null) return false;
  if (id !== currentId) return true;
  const written = writtenAt(metadata);
  return written !== null && now - written > MAX_AGE_MS;
}

export type Pruned = { deleted: number; complete: boolean };

/**
 * Deletes stale pages, then other builds' host lists, within `budget` KV operations.
 * `complete` is false when the budget ran out first.
 */
export async function prunePageCache(
  kv: CacheKv,
  currentId: string,
  now: number,
  budget = OPS_PER_RUN,
): Promise<Pruned> {
  let ops = 0;
  let deleted = 0;
  for (const [prefix, stale] of [
    [PAGE_PREFIX, (name: string, meta: unknown) => isStalePage(name, meta, currentId, now)],
    [HOST_PREFIX, (name: string) => buildIdOf(name, HOST_PREFIX) !== currentId],
  ] as const) {
    let cursor: string | undefined;
    do {
      if (ops >= budget) return { deleted, complete: false };
      const page = await kv.list({ prefix, cursor, limit: 1000 });
      ops++;
      for (const key of page.keys) {
        if (!stale(key.name, key.metadata)) continue;
        if (ops >= budget) return { deleted, complete: false };
        await kv.delete(key.name);
        ops++;
        deleted++;
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
  }
  return { deleted, complete: true };
}
