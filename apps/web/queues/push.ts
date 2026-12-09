/**
 * Sends push notifications through Expo. Messages come from the poll (the morning
 * Hukamnama and Katha alerts), the 15-minute alerts cron, and this consumer itself (the
 * receipts check). The logic is src/pipeline/push.ts.
 */
import { defineQueue } from "void";

import env from "../env.ts";
import { d1Devices } from "../src/pipeline/device-store.ts";
import { handlePush, type PushMessage } from "../src/pipeline/push.ts";
import { enqueuePushLater } from "../src/pipeline/push-queue.ts";

export const maxBatchSize = 10;
/** Each message is one Expo request of up to 100 pushes; Expo allows 600 pushes a second. */
export const maxConcurrency = 2;
export const maxRetries = 5;
export const retryDelay = 60;

export default defineQueue<PushMessage>(async (batch) => {
  for (const msg of batch.messages) {
    try {
      const outcome = await handlePush(msg.body, {
        fetch,
        devices: d1Devices,
        enqueue: enqueuePushLater,
        accessToken: env.EXPO_ACCESS_TOKEN,
        dryRun: env.PUSH_DRY_RUN,
        // attempts counts from 1, so the last of maxRetries retries is attempt maxRetries + 1.
        finalAttempt: msg.attempts > maxRetries,
      });
      if ("ack" in outcome) msg.ack();
      else msg.retry({ delaySeconds: outcome.retryAfterSec });
    } catch (error) {
      console.error(`push: message ${msg.id} failed`, error);
      msg.retry();
    }
  }
});
