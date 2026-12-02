/** The app's R2 bucket as the small get/put the pipeline needs. */
import { storage } from "void/storage";

import type { DayStore } from "../poll-hukamnama.ts";

export const r2: DayStore = {
  async get(key) {
    const object = await storage.get(key);
    return object ? object.text() : null;
  },
  async put(key, json) {
    await storage.put(key, json, {
      httpMetadata: { contentType: "application/json; charset=utf-8" },
    });
  },
};
