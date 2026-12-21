/**
 * Every hour: drop cached pages left by earlier builds, and this build's pages nobody has
 * opened in a week, so Void's page cache stays under KV's free 1 GB. Why Void needs the help
 * is in src/pipeline/page-cache.ts, where the rule is tested.
 */
import { defineScheduled } from "void";

import { type CacheKv, prunePageCache } from "../src/pipeline/page-cache.ts";

// Off the hour, so it doesn't run in the same minute as the other jobs.
export const cron = "23 * * * *";

export default defineScheduled(async (controller, env) => {
  // Void hides ISR_CACHE and the build id from request handlers, but in framework mode a
  // cron gets the Worker's own env, with the id stamped on it. If a Void update hides them
  // here too (or in local dev, with no page cache), skip: never guess which build is live.
  const raw = env as Record<string, unknown>;
  const kv = raw.ISR_CACHE as CacheKv | undefined;
  const currentId = raw.__VOID_ISR_DEPLOYMENT_ID;
  if (!kv || typeof currentId !== "string" || !currentId) {
    console.log("prune-page-cache: skipped (no ISR_CACHE binding or build id)");
    return;
  }
  const { deleted, complete } = await prunePageCache(kv, currentId, controller.scheduledTime);
  console.log(`prune-page-cache: deleted ${deleted} key(s)${complete ? "" : ", more next run"}`);
});
