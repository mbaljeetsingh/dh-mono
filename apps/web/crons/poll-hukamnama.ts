/**
 * Polls for the morning's Hukamnama and writes it to R2 as `days/YYYY-MM-DD.json` and
 * `today.json`. The logic lives in src/poll-hukamnama.ts, where it is tested.
 */
import { defineScheduled } from "void";
import { storage } from "void/storage";

import { type DayStore, pollHukamnama } from "../src/poll-hukamnama.ts";

/**
 * Every two minutes from 22:00 to 02:30 UTC, which is 3:30 to 8:00 AM in Amritsar: the
 * Hukamnama is taken in the early morning and SGPC's recordings follow within hours.
 */
export const cron = ["*/2 22,23,0,1 * * *", "0-30/2 2 * * *"];

const r2: DayStore = {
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

export default defineScheduled(async () => {
  const { date, wrote } = await pollHukamnama({ fetch, store: r2, now: new Date() });
  console.log(
    wrote.length
      ? `poll-hukamnama: ${date}, wrote ${wrote.join(", ")}`
      : `poll-hukamnama: ${date} unchanged, skipped`,
  );
});
