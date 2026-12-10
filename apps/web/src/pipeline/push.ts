/**
 * Sending through Expo's push service, for queues/push.ts.
 *
 * One `send` message is one Expo request: up to 100 devices (the producers batch them in
 * `sendMessages`). Expo answers each message with a ticket at once and with a receipt
 * about 15 minutes later; either can say the token is dead (`DeviceNotRegistered`: the app
 * was uninstalled or notifications turned off), and those devices are deleted. Receipts
 * are fetched by queueing a `receipts` message with a delay, so nothing waits.
 *
 * A device is marked told only after Expo has its message, so a send cut short (the Worker
 * killed mid-request) is sent again, within the half hour alerts.ts allows: at worst a rare
 * second ring. Two
 * producers can queue one device (the poll and the cron near publication); the queue runs one
 * batch at a time (queues/push.ts), so the second message finds it already marked.
 */
import type { AlertKind, SendMessage } from "./alerts.ts";

export const EXPO_SEND = "https://exp.host/--/api/v2/push/send";
export const EXPO_RECEIPTS = "https://exp.host/--/api/v2/push/getReceipts";
/** Expo keeps receipts for a day and has most within 15 minutes. */
export const RECEIPT_DELAY_SEC = 15 * 60;

export type ReceiptsMessage = { type: "receipts"; tickets: { id: string; deviceId: number }[] };
export type PushMessage = SendMessage | ReceiptsMessage;

export interface DeviceStore {
  /** Devices among `ids` that still exist and have not had this alert for `date`. */
  pending(
    ids: readonly number[],
    alert: AlertKind,
    date: string,
  ): Promise<{ id: number; token: string }[]>;
  markSent(ids: readonly number[], alert: AlertKind, date: string): Promise<void>;
  remove(ids: readonly number[]): Promise<void>;
}

export interface PushDeps {
  fetch: typeof globalThis.fetch;
  devices: DeviceStore;
  /** Queue a follow-up message (the receipts check), after `delaySeconds`. */
  enqueue(message: PushMessage, delaySeconds: number): Promise<void>;
  accessToken?: string;
  /** Log instead of calling Expo. */
  dryRun: boolean;
  log?: (line: string) => void;
}

/** What the queue should do with the message. */
export type PushOutcome = { ack: true } | { retryAfterSec: number };

type Ticket =
  | { status: "ok"; id: string }
  | { status: "error"; message: string; details?: { error?: string } };
type Receipt =
  | { status: "ok" }
  | { status: "error"; message: string; details?: { error?: string } };

export async function handlePush(message: PushMessage, deps: PushDeps): Promise<PushOutcome> {
  return message.type === "send" ? send(message, deps) : receipts(message, deps);
}

async function send(message: SendMessage, deps: PushDeps): Promise<PushOutcome> {
  const log = deps.log ?? console.log;
  const targets = await deps.devices.pending(message.deviceIds, message.alert, message.date);
  if (!targets.length) return { ack: true };

  const notifications = targets.map((t) => ({
    to: t.token,
    title: message.title,
    body: message.body,
    sound: "default",
    // Android: high priority, or FCM may hold the alert until a sleeping phone's next Doze
    // window (iOS is high by default); and the "default" channel the app creates (use-alerts.ts),
    // or it lands in a fallback channel the reader can't recognise in Settings.
    priority: "high",
    channelId: "default",
    // Opens the day in the app; the web uses the same path.
    data: { url: `/${message.date}`, date: message.date, alert: message.alert },
  }));

  if (deps.dryRun) {
    // A warning, so production left on the default (PUSH_DRY_RUN unset) shows in the logs.
    (deps.log ?? console.warn)(
      `push (dry run, PUSH_DRY_RUN is not false): ${message.alert} ${message.date} to ${targets.length} device(s): ${message.title} / ${message.body}`,
    );
    await deps.devices.markSent(
      targets.map((t) => t.id),
      message.alert,
      message.date,
    );
    return { ack: true };
  }

  const res = await expo(deps, EXPO_SEND, notifications);
  if ("retryAfterSec" in res) return res;
  const tickets = (res.json as { data?: Ticket[] }).data ?? [];

  const sent: number[] = [];
  const dead: number[] = [];
  const again: number[] = [];
  const toCheck: ReceiptsMessage["tickets"] = [];
  targets.forEach((target, i) => {
    const ticket = tickets[i];
    if (ticket?.status === "ok") {
      sent.push(target.id);
      toCheck.push({ id: ticket.id, deviceId: target.id });
      return;
    }
    if (ticket?.details?.error === "DeviceNotRegistered") return dead.push(target.id);
    // Left unmarked when it may work later: Expo's rate limit, our push credentials (fixed
    // in Expo, not on the phone), or no ticket at all. The message is retried (below), and
    // only devices still unmarked are sent again. Any other error (MessageTooBig) fails the
    // same way again, so the device is marked told.
    const error = ticket?.details?.error;
    const later = !ticket || error === "MessageRateExceeded" || error === "InvalidCredentials";
    if (later) again.push(target.id);
    else sent.push(target.id);
    log(`push: ticket error for device ${target.id}: ${ticket ? ticket.message : "no ticket"}`);
  });

  if (sent.length) await deps.devices.markSent(sent, message.alert, message.date);
  if (dead.length) await deps.devices.remove(dead);
  if (toCheck.length) await deps.enqueue({ type: "receipts", tickets: toCheck }, RECEIPT_DELAY_SEC);
  log(
    `push: ${message.alert} ${message.date}: ${sent.length} sent, ${dead.length} dropped, ${again.length} to retry`,
  );
  // The queue's retries (maxRetries in queues/push.ts) bound this.
  return again.length ? { retryAfterSec: 60 } : { ack: true };
}

async function receipts(message: ReceiptsMessage, deps: PushDeps): Promise<PushOutcome> {
  if (deps.dryRun || !message.tickets.length) return { ack: true };
  const res = await expo(deps, EXPO_RECEIPTS, { ids: message.tickets.map((t) => t.id) });
  if ("retryAfterSec" in res) return res;
  const byId = (res.json as { data?: Record<string, Receipt> }).data ?? {};
  const dead = message.tickets
    .filter((t) => {
      const receipt = byId[t.id];
      return receipt?.status === "error" && receipt.details?.error === "DeviceNotRegistered";
    })
    .map((t) => t.deviceId);
  if (dead.length) await deps.devices.remove(dead);
  return { ack: true };
}

/** POST to Expo. Rate limits and server errors come back as a retry, anything else throws. */
async function expo(
  deps: PushDeps,
  url: string,
  body: unknown,
): Promise<{ json: unknown } | { retryAfterSec: number }> {
  // Called bare: on Workers, deps.fetch(...) throws "Illegal invocation" (see align-trigger.ts).
  const { fetch } = deps;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      ...(deps.accessToken && { authorization: `Bearer ${deps.accessToken}` }),
    },
    body: JSON.stringify(body),
  });
  if (res.status === 429 || res.status >= 500) {
    const after = Number(res.headers.get("retry-after"));
    return { retryAfterSec: Number.isFinite(after) && after > 0 ? after : 60 };
  }
  if (!res.ok) throw new Error(`Expo answered ${res.status}: ${await res.text()}`);
  return { json: await res.json() };
}
