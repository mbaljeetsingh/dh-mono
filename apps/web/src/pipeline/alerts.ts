/**
 * Who gets told, and when. Pure functions: the producers (crons/poll-hukamnama.ts and
 * crons/alerts-at-time.ts) load devices and call these; queues/push.ts sends.
 *
 * Two alert modes:
 * - `published`: the moment the poll first writes the day.
 * - `at_time`: at the device's chosen local time, the first time it comes round after the
 *   Hukamnama is out. If that time passed shortly before publication (within
 *   `LATE_GRACE_MIN`, say a 4:00 alert in Amritsar on a morning it came out at 4:30), the
 *   device is told at publication instead of waiting almost a day.
 */
import { type Day, observancesOn, rahaoVerses } from "@dh/core";

export const WINDOW_MIN = 15;
/** How long an `at_time` alert that came before publication waits for it. */
export const LATE_GRACE_MIN = 180;
/**
 * A day is no longer "today's" for an alert this long after it was published: by then the
 * next day is due (BaniDB takes it at about the same time each morning). An alert that the
 * old day is too stale for and the new one isn't out yet for is sent at publication
 * (`dueAtPublish`), so nobody is sent yesterday's shabad as today's.
 */
const FRESH_MS = 23 * 3600_000;
/** Expo takes at most 100 messages per request; one queue message is one request. */
export const EXPO_BATCH = 100;

export type AlertKind = "hukamnama" | "katha";

export interface AlertDevice {
  id: number;
  timeZone: string;
  alertMode: "published" | "at_time";
  alertTime: string | null;
  /** Wants Sangrand and Gurpurab named in the morning alert. */
  calendarDays?: boolean;
}

const DAY_MIN = 24 * 60;
const mod = (n: number, m: number) => ((n % m) + m) % m;

/** Minutes past local midnight at `at` in `timeZone`, from the zone's own rules (DST included). */
export function localMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return get("hour") * 60 + get("minute");
}

/** `HH:MM` as minutes past midnight, or null. */
export function parseAlertTime(time: string | null): number | null {
  const m = time && /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The start of the 15-minute window a cron fire belongs to, however late it fired. */
export function windowStart(scheduledTime: number): Date {
  const step = WINDOW_MIN * 60_000;
  return new Date(Math.floor(scheduledTime / step) * step);
}

/**
 * When, within the window starting at `start`, this device's alert time falls, or null.
 *
 * The window is measured on the device's own clock: from its local time at `start` to its
 * local time 15 minutes later. On the night clocks go forward that span is longer (01:45
 * to 03:00), so a 02:30 alert, a time that never happens that night, still goes out. When
 * they go back the clock runs backwards (01:45 to 01:00) and the window is just 15
 * minutes; the repeated hour can then match twice, which the consumer's per-day dedupe
 * absorbs.
 */
export function alertInWindow(device: AlertDevice, start: Date): Date | null {
  const alert = parseAlertTime(device.alertTime);
  if (device.alertMode !== "at_time" || alert === null) return null;
  const end = new Date(start.getTime() + WINDOW_MIN * 60_000);
  const from = localMinutes(start, device.timeZone);
  let span = mod(localMinutes(end, device.timeZone) - from, DAY_MIN);
  if (span > 120) span = WINDOW_MIN; // clocks went back
  const offset = mod(alert - from, DAY_MIN);
  if (offset >= span) return null;
  return new Date(start.getTime() + Math.min(offset, WINDOW_MIN - 1) * 60_000);
}

/**
 * `at_time` devices due in this cron window: their time falls in it, and comes at or after
 * the day's publication (earlier ones were told by the publish sweep), within a day of it.
 * In the publication's own window, a cron that fires late (Cloudflare runs them seconds after
 * the quarter hour) can run after the day is out; once the publish sweep has run
 * (`publishSwept`, the poll's alerts/<date>/hukamnama marker), it leaves out the devices the
 * sweep took, so one device isn't queued twice. The consumer's claim absorbs any repeat that
 * gets through.
 */
export function dueInWindow<D extends AlertDevice>(
  devices: readonly D[],
  publishedAt: string | undefined,
  scheduledTime: number,
  publishSwept = false,
): D[] {
  if (!publishedAt) return [];
  const published = Date.parse(publishedAt);
  const start = windowStart(scheduledTime);
  if (start.getTime() - published >= FRESH_MS) return [];
  const swept =
    publishSwept && windowStart(published).getTime() === start.getTime()
      ? new Set(dueAtPublish(devices, new Date(published)))
      : undefined;
  return devices.filter((d) => {
    if (swept?.has(d)) return false;
    const at = alertInWindow(d, start);
    return at !== null && at.getTime() >= published && at.getTime() - published < FRESH_MS;
  });
}

/**
 * Devices to tell the moment a day is published: every `published` device, every `at_time`
 * device whose time came round in the `LATE_GRACE_MIN` before publication, and every one
 * whose time is still to come in the publication's own 15-minute window. That window's cron
 * usually ran at its start, before the day was out, so it can't tell them; one that fires late,
 * after it, leaves them to this (`dueInWindow`).
 */
export function dueAtPublish<D extends AlertDevice>(devices: readonly D[], publishedAt: Date): D[] {
  const windowEnd = windowStart(publishedAt.getTime()).getTime() + WINDOW_MIN * 60_000;
  const leftInWindow = Math.ceil((windowEnd - publishedAt.getTime()) / 60_000);
  return devices.filter((d) => {
    if (d.alertMode === "published") return true;
    const alert = parseAlertTime(d.alertTime);
    if (alert === null) return false;
    const now = localMinutes(publishedAt, d.timeZone);
    const ago = mod(now - alert, DAY_MIN);
    const ahead = mod(alert - now, DAY_MIN);
    return ago <= LATE_GRACE_MIN || (ahead > 0 && ahead < leftInWindow);
  });
}

export type SendMessage = {
  type: "send";
  alert: AlertKind;
  date: string;
  title: string;
  body: string;
  deviceIds: number[];
};

/** The Rahao line, the shabad's centre: the first line of the pada marked ਰਹਾਉ. */
export function rahaoLine(day: Day): string | null {
  const first = [...rahaoVerses(day.verses)].sort((a, b) => a - b)[0];
  return first === undefined ? null : day.verses[first]!.gurmukhi;
}

/**
 * The Sangrand or Gurpurab the day falls on, to open the morning alert's body. `day.date` is the
 * Amritsar date, which is the date SGPC's Jantri gives, wherever the phone is. Only these two
 * kinds: Masya, Puranmashi and the historical days come round too often for an alert.
 */
export function calendarTitle(date: string): string | null {
  const today = observancesOn(date).filter((o) => o.date === date);
  const pick = today.find((o) => o.kind === "sangrand") ?? today.find((o) => o.kind === "gurpurab");
  return pick ? pick.en : null;
}

export function alertText(
  alert: AlertKind,
  day: Day,
  calendarDays = false,
): { title: string; body: string } {
  // The titles name Sri Darbar Sahib and stay short: on a Galaxy S23 a grouped notification
  // shows about 25 characters of title beside the time (26 here just fit), and not the app's name.
  if (alert === "katha") {
    return {
      title: "Sri Darbar Sahib Katha",
      body: `Today's Katha is ready to follow verse by verse: ${day.shabad.raag.english}, Ang ${day.shabad.ang}.`,
    };
  }
  const text = rahaoLine(day) ?? `${day.shabad.raag.english}, Ang ${day.shabad.ang}`;
  // One notification, not two: on a Sangrand or Gurpurab the usual alert names the day. In
  // the body, since a Gurpurab's name ("Parkash Gurpurab of Sri Guru Tegh Bahadur Sahib Ji")
  // would push the title past what a phone shows.
  const occasion = calendarDays ? calendarTitle(day.date) : null;
  return { title: "Sri Darbar Sahib Hukamnama", body: occasion ? `${occasion} · ${text}` : text };
}

/**
 * One queue message per Expo request's worth of devices. Devices that asked for calendar
 * days and those that didn't get separate messages, since their bodies differ.
 */
export function sendMessages(
  alert: AlertKind,
  day: Day,
  devices: readonly Pick<AlertDevice, "id" | "calendarDays">[],
): SendMessage[] {
  // Split by the device's choice only on a day that has a Sangrand or Gurpurab to name.
  const split = alert === "hukamnama" && calendarTitle(day.date) !== null;
  const groups = split
    ? [false, true].map((on) => ({
        text: alertText(alert, day, on),
        ids: devices.filter((d) => Boolean(d.calendarDays) === on).map((d) => d.id),
      }))
    : [{ text: alertText(alert, day), ids: devices.map((d) => d.id) }];
  const out: SendMessage[] = [];
  for (const { text, ids } of groups)
    for (let i = 0; i < ids.length; i += EXPO_BATCH)
      out.push({
        type: "send",
        alert,
        date: day.date,
        ...text,
        deviceIds: ids.slice(i, i + EXPO_BATCH),
      });
  return out;
}
