/** The app's R2 bucket as the small get/put/list/delete the pipeline needs. */
import { storage } from "void/storage";

import type { DayStore } from "../poll-hukamnama.ts";

export const r2: Required<DayStore> = {
  async get(key) {
    const object = await storage.get(key);
    return object ? object.text() : null;
  },
  async put(key, json) {
    await storage.put(key, json, {
      httpMetadata: { contentType: "application/json; charset=utf-8" },
    });
  },
  // R2 gives at most 1000 keys a page: follow the cursor until `limit` keys or the end.
  async list(prefix, limit = 1000) {
    const keys: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await storage.list({
        prefix,
        limit: Math.min(1000, limit - keys.length),
        cursor,
      });
      keys.push(...page.objects.map((o) => o.key));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor && keys.length < limit);
    return keys;
  },
  async delete(key) {
    await storage.delete(key);
  },
};
