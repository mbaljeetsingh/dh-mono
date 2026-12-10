/**
 * Every 15 minutes: queue the Hukamnama for devices due and not yet told about today's
 * (`dueNow` in src/pipeline/alerts.ts): mostly "at my time" ones whose time has come, and
 * any whose send failed earlier.
 */
import { parseDay } from "@dh/core";
import { defineScheduled } from "void";

import { dueNow, sendMessages } from "../src/pipeline/alerts.ts";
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
  const due = dueNow(await candidates("hukamnama", day.date), day, new Date());
  if (!due.length) return;
  await enqueuePush(sendMessages("hukamnama", day, due));
  console.log(`alerts-at-time: queued ${day.date} for ${due.length} device(s)`);
});
