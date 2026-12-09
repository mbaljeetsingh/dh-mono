/**
 * Sending through Expo's push service, for queues/push.ts.
 *
 * One `send` message is one Expo request: up to 100 devices (the producers batch them in
 * `sendMessages`). Expo answers each message with a ticket at once and with a receipt
 * about 15 minutes later; either can say the token is dead (`DeviceNotRegistered`: the app
 * was uninstalled or notifications turned off), and those devices are deleted. Receipts
 * are fetched by queueing a `receipts` message with a delay, so nothing waits.
 */
import type { AlertKind, SendMessage } from "./alerts.ts";

export const EXPO_SEND = "https://exp.host/--/api/v2/push/send";
export const EXPO_RECEIPTS = "https://exp.host/--/api/v2/push/getReceipts";
/** Expo keeps receipts for a day and has most within 15 minutes. */
export const RECEIPT_DELAY_SEC = 15 * 60;

export type ReceiptsMessage = { type: "receipts"; tickets: { id: string; deviceId: number }[] };
export type PushMessage = SendMessage | ReceiptsMessage;

/** A device this consumer took for an alert, with the day it had last been told about before. */
export type Claimed = { id: number; token: string; before: string | null };

export interface DeviceStore {
  /**
   * Marks the devices among `ids` that still exist and haven't had this alert for `date` as
   * told, and returns them. One statement decides who is taken, so two batches running at once
   * (the queue's maxConcurrency) can't both take a device and ring it twice.
   */
  claim(ids: readonly number[], alert: AlertKind, date: string): Promise<Claimed[]>;
  /** Hands claimed devices back, when the send didn't happen and the queue will retry it. */
  release(claimed: readonly Claimed[], alert: AlertKind, date: string): Promise<void>;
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
  /**
   * The queue's last try at this message: devices it can't send to stay marked told, since
   * unmarked, a later window cron would send them this day the next morning as if it were
   * that day's.
   */
  finalAttempt?: boolean;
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
  // Marked told before sending; handed back for the queue's retry only when Expo didn't take
  // them (unreachable, busy, or a ticket asking to try again), and never on the last try (see
  // finalAttempt). A device whose ticket is any other error stays marked.
  const targets = await deps.devices.claim(message.deviceIds, message.alert, message.date);
  if (!targets.length) return { ack: true };
  const release = async (which: readonly Claimed[]) => {
    if (deps.finalAttempt || !which.length) return;
    try {
      await deps.devices.release(which, message.alert, message.date);
    } catch (error) {
      // Logged, not thrown: the error that made the send fail is the one the queue should see.
      log(`push: handing back ${which.length} device(s) failed: ${String(error)}`);
    }
  };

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
    return { ack: true };
  }

  let res: Awaited<ReturnType<typeof expo>>;
  try {
    res = await expo(deps, EXPO_SEND, notifications);
  } catch (error) {
    await release(targets);
    throw error;
  }
  if ("retryAfterSec" in res) {
    await release(targets);
    return res;
  }
  const tickets = (res.json as { data?: Ticket[] }).data ?? [];

  const sent: number[] = [];
  const dead: number[] = [];
  const again: Claimed[] = [];
  const toCheck: ReceiptsMessage["tickets"] = [];
  targets.forEach((target, i) => {
    const ticket = tickets[i];
    if (ticket?.status === "ok") {
      sent.push(target.id);
      toCheck.push({ id: ticket.id, deviceId: target.id });
    } else if (ticket?.details?.error === "DeviceNotRegistered") dead.push(target.id);
    else {
      // No ticket, or Expo's "too many to this device, try later": not sent, so worth a retry.
      if (!ticket || ticket.details?.error === "MessageRateExceeded") again.push(target);
      log(`push: ticket error for device ${target.id}: ${ticket ? ticket.message : "no ticket"}`);
    }
  });

  // Handed back first, so a failure below still leaves them to the retry, which claims only
  // these; the rest are marked told.
  const retry = again.length > 0 && !deps.finalAttempt;
  if (retry) await release(again);
  if (dead.length) await deps.devices.remove(dead);
  if (toCheck.length) await deps.enqueue({ type: "receipts", tickets: toCheck }, RECEIPT_DELAY_SEC);
  log(`push: ${message.alert} ${message.date}: ${sent.length} sent, ${dead.length} dropped`);
  return retry ? { retryAfterSec: 60 } : { ack: true };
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
