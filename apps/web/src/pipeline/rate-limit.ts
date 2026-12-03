/**
 * Fixed-window counters in D1 (`rate_limits`). Void has no rate limiter in framework mode,
 * and D1 is already here and consistent, which KV is not.
 */
import { db, sql } from "void/db";

import { rateLimits } from "../../db/schema.ts";

/** Takes one slot of `key`'s window. True if it was under `limit`. */
export async function takeSlot(
  key: string,
  limit: number,
  windowSec: number,
  now = Date.now(),
): Promise<boolean> {
  const windowStart = Math.floor(now / 1000 / windowSec) * windowSec;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.windowStart} = ${windowStart} THEN ${rateLimits.count} + 1 ELSE 1 END`,
        windowStart,
      },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? 1) <= limit;
}
