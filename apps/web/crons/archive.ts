/**
 * Every 10 minutes: work through past days asked for under `pending/` (someone opened one,
 * the aligner uploaded timings, or the nightly sweep reached it). Once a night it also runs
 * the sweep, and until every day held has its row in the day index, it fills in some more of
 * them. The logic is in src/pipeline/archive.ts, where it is tested.
 */
import { defineScheduled } from "void";

import env from "../env.ts";
import { githubDispatchFrom } from "../src/pipeline/align-trigger.ts";
import { backfillIndex, processPending, sweep } from "../src/pipeline/archive.ts";
import { r2 } from "../src/pipeline/r2.ts";

export const cron = "*/10 * * * *";

/** 19:00 UTC is 00:30 in Amritsar: quiet, and hours before the morning poll starts. */
const SWEEP_HOUR_UTC = 19;

export default defineScheduled(async (controller) => {
  const now = new Date(controller.scheduledTime);
  if (now.getUTCHours() === SWEEP_HOUR_UTC && now.getUTCMinutes() < 10) {
    console.log(`archive: sweep queued ${await sweep(r2, now)} past day(s)`);
  }

  const dispatch = githubDispatchFrom({
    fetch,
    token: env.GITHUB_DISPATCH_TOKEN,
    repository: env.GITHUB_REPOSITORY,
  });
  if (!dispatch)
    console.log("archive: aligner not started (GITHUB_DISPATCH_TOKEN or GITHUB_REPOSITORY unset)");

  const done = await processPending({ fetch, store: r2, now, dispatch });
  for (const d of done) console.log(`archive: ${d.date} (${d.reason}) ${d.outcome}`);

  // Last, so a failure here holds up nothing else.
  const indexed = await backfillIndex(r2, now);
  if (indexed) console.log(`archive: ${indexed} day(s) added to the day index`);
});
