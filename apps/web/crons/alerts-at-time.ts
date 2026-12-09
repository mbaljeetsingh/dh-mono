/**
 * Every 15 minutes: queue "Today's Hukamnama" for devices that chose "at my time" and
 * whose local time falls in this window. Who is due is decided in src/pipeline/alerts.ts.
 */
import { parseDay } from "@dh/core";
import { defineScheduled } from "void";

import { dueInWindow, sendMessages } from "../src/pipeline/alerts.ts";
import { candidates } from "../src/pipeline/device-store.ts";
import { clearOldRateLimits } from "../src/pipeline/devices.ts";
import { enqueuePush } from "../src/pipeline/push-queue.ts";
import { r2 } from "../src/pipeline/r2.ts";
import { alertedKey, TODAY_KEY } from "../src/poll-hukamnama.ts";

export const cron = "*/15 * * * *";

export default defineScheduled(async (controller) => {
  await clearOldRateLimits();
  const raw = await r2.get(TODAY_KEY);
  if (!raw) return;
  const day = parseDay(JSON.parse(raw));
  const due = dueInWindow(
    await candidates("hukamnama", day.date),
    day.publishedAt,
    controller.scheduledTime,
    (await r2.get(alertedKey("hukamnama", day.date))) !== null,
  );
  if (!due.length) return;
  await enqueuePush(sendMessages("hukamnama", day, due));
  console.log(`alerts-at-time: queued ${day.date} for ${due.length} device(s)`);
});
