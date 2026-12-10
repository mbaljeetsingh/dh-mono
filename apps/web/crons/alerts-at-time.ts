/**
 * Every 15 minutes: queue the Hukamnama for devices due and not yet told about today's
 * (`dueNow` in src/pipeline/alerts.ts): "at my time" ones whose time came in the last half
 * hour, and any left unmarked by a send in that half hour (a rate-limited or missing ticket).
 */
import { parseDay, publishedLate } from "@dh/core";
import { defineScheduled } from "void";

import { dueNow, SEND_WITHIN_MIN, sendMessages } from "../src/pipeline/alerts.ts";
import { candidates } from "../src/pipeline/device-store.ts";
import { clearOldRateLimits } from "../src/pipeline/devices.ts";
import { enqueuePush } from "../src/pipeline/push-queue.ts";
import { r2 } from "../src/pipeline/r2.ts";
import { TODAY_KEY } from "../src/poll-hukamnama.ts";

export const cron = "*/15 * * * *";

export default defineScheduled(async () => {
  await clearOldRateLimits();
  const raw = await r2.get(TODAY_KEY);
  if (!raw) return;
  const day = parseDay(JSON.parse(raw));
  const now = new Date();
  const due = dueNow(await candidates("hukamnama", day.date), day, now);
  if (!due.length) return;
  // In the half hour after a late publication, the same note as the poll's message.
  const fresh = now.getTime() - Date.parse(day.publishedAt ?? "") < SEND_WITHIN_MIN * 60_000;
  await enqueuePush(sendMessages("hukamnama", day, due, fresh && publishedLate(day)));
  console.log(`alerts-at-time: queued ${day.date} for ${due.length} device(s)`);
});
