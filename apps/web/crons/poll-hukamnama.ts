/**
 * Polls for the morning's Hukamnama and writes it to R2 as `days/YYYY-MM-DD.json` and
 * `today.json`: the only writer of today.json and of today's day file (the archive and
 * `refreshDay` write past days). After writing it starts the aligner for any
 * new recording and queues the alerts a new day or new Katha chapters call for. The logic
 * lives in src/poll-hukamnama.ts and src/pipeline/, where it is tested.
 */
import { amritsarDate, publishedLate } from "@dh/core";
import { defineScheduled } from "void";

import env from "../env.ts";
import { dueNow, sendMessages } from "../src/pipeline/alerts.ts";
import { githubDispatch, requestAlignments } from "../src/pipeline/align-trigger.ts";
import { candidates } from "../src/pipeline/device-store.ts";
import { enqueuePush } from "../src/pipeline/push-queue.ts";
import { r2 } from "../src/pipeline/r2.ts";
import { markAlerted, pollHukamnama } from "../src/poll-hukamnama.ts";

/**
 * Every two minutes from 22:00 to 01:58 UTC (3:30 to 7:28 AM in Amritsar), when the
 * Hukamnama is taken and SGPC uploads the recitation; then every five minutes to 07:55 UTC
 * (1:25 PM), because the Katha recording comes hours later (03:47 UTC on 2 Dec 2026) and
 * the aligner's timings for each recording arrive some minutes after it. Then every 15
 * minutes to 12:45 UTC (6:15 PM), so timings that come late (a slow aligner run, its hourly
 * retry, a late Katha) still reach the day that afternoon, with their "Katha is ready" alert,
 * rather than the next morning.
 */
export const cron = ["*/2 22,23,0,1 * * *", "*/5 2-7 * * *", "*/15 8-12 * * *"];

export default defineScheduled(async () => {
  const now = new Date();
  const result = await pollHukamnama({ fetch, store: r2, now });
  const { day } = result;
  console.log(
    // The source says when SGPC had the day before BaniDB: the first "from SGPC" line of a
    // morning is when SGPC's text went up (to within the poll's two minutes).
    `poll-hukamnama: ${day.date} from ${result.source === "sgpc" ? "SGPC" : "BaniDB"}` +
      (result.wrote.length ? `, wrote ${result.wrote.join(", ")}` : " unchanged") +
      (Object.keys(result.timings).length ? `, timings ${JSON.stringify(result.timings)}` : ""),
  );

  if (amritsarDate(now) === day.date) await startAligner(result.day, now);

  if (result.firstPublished && day.publishedAt) {
    const due = dueNow(await candidates("hukamnama", day.date), day, now);
    // "Out late" only when SGPC itself was late: publishedAt is when the poll first had the
    // day, which is later than SGPC whenever BaniDB had to stand in (8 Dec 2026).
    const late = result.source === "sgpc" && publishedLate(day);
    await enqueuePush(sendMessages("hukamnama", day, due, late));
    await markAlerted(r2, "hukamnama", day.date, now);
    console.log(`poll-hukamnama: queued the Hukamnama alert for ${due.length} device(s)`);
  }
  if (result.kathaReady) {
    const due = await candidates("katha", day.date);
    await enqueuePush(sendMessages("katha", day, due));
    await markAlerted(r2, "katha", day.date, now);
    console.log(`poll-hukamnama: queued the Katha alert for ${due.length} device(s)`);
  }
});

/** Today's recordings go to the aligner from here; past days' from crons/archive.ts. */
async function startAligner(day: Parameters<typeof requestAlignments>[0], now: Date) {
  if (!env.GITHUB_DISPATCH_TOKEN || !env.GITHUB_REPOSITORY) {
    console.log(
      "poll-hukamnama: aligner not started (GITHUB_DISPATCH_TOKEN or GITHUB_REPOSITORY unset)",
    );
    return;
  }
  const dispatch = githubDispatch({
    fetch,
    token: env.GITHUB_DISPATCH_TOKEN,
    repository: env.GITHUB_REPOSITORY,
  });
  try {
    const started = await requestAlignments(day, r2, dispatch, now);
    if (started.length)
      console.log(`poll-hukamnama: started align.yml for ${day.date} ${started.join(", ")}`);
  } catch (error) {
    // The day is already written; the next poll tries the dispatch again.
    console.error("poll-hukamnama: could not start the aligner", error);
  }
}
