/**
 * Producing to the `push` queue (consumer: queues/push.ts).
 *
 * `queues.push` is typed by `.void/queues.d.ts`, which Void generates for native Void apps
 * only; in framework mode (TanStack Start) it stays empty, so this names the queue's type.
 *
 * Void 1.12 also gives the framework-mode dev server no queue producer binding (deploy does
 * bind it). Locally a send therefore fails with "Missing Cloudflare binding 'QUEUE_PUSH'";
 * that one error is logged and the messages printed, so the poll still finishes, and the
 * consumer is exercised by POSTing them to /__void/queue instead (see AGENTS.md).
 */
import { queues } from "void/queues";

import type { PushMessage } from "./push.ts";

interface PushQueue {
  send(body: PushMessage, options?: { delaySeconds?: number }): Promise<void>;
  sendBatch(messages: { body: PushMessage }[]): Promise<void>;
}

const pushQueue = () => (queues as unknown as { push: PushQueue }).push;

/** Cloudflare takes at most 100 messages per sendBatch. */
export async function enqueuePush(messages: readonly PushMessage[]): Promise<void> {
  for (let i = 0; i < messages.length; i += 100) {
    const part = messages.slice(i, i + 100);
    await unlessUnbound(part, () => pushQueue().sendBatch(part.map((body) => ({ body }))));
  }
}

export async function enqueuePushLater(message: PushMessage, delaySeconds: number): Promise<void> {
  await unlessUnbound([message], () => pushQueue().send(message, { delaySeconds }));
}

async function unlessUnbound(messages: readonly PushMessage[], send: () => Promise<void>) {
  try {
    await send();
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !error.message.includes("Missing Cloudflare binding 'QUEUE_PUSH'")
    )
      throw error;
    console.error(
      `push queue unbound (framework-mode dev server); not queued: ${JSON.stringify(messages)}`,
    );
  }
}
