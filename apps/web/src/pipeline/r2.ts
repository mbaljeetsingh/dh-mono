/** The app's R2 bucket as the small get/put/list/delete the pipeline needs, and the day index. */
import { storage } from "void/storage";

import type { DayStore } from "../poll-hukamnama.ts";
import { indexDays } from "./day-index.ts";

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
  async list(prefix, limit = 1000) {
    const listed = await storage.list({ prefix, limit });
    return listed.objects.map((o) => o.key);
  },
  async delete(key) {
    await storage.delete(key);
  },
  index: indexDays,
};
