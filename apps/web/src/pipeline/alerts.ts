/**
 * Who gets told, and when. Pure functions: the producers (crons/poll-hukamnama.ts and
 * crons/alerts-at-time.ts) load the devices not yet told about the day and call `dueNow`;
 * queues/push.ts sends, once a day per device.
 *
 * One rule, run by the poll the moment a day is out and by the 15-minute cron the rest of
 * the time: each device has one moment a day (`alertMoment`) and is sent in the half hour after it.
 * - `published`: as soon as the day is out.
 * - `at_time`: at the device's chosen time, with the newest Hukamnama, never yesterday's as
 *   today's. When the time comes and the newest day is older than today both in Amritsar and
 *   on the phone (a 5:00 alert in Amritsar before the 5:46 publication, or on a morning it is
 *   out at 9:40), it waits for the new day and goes out when that is published (`heldFor`).
 *   The app says so under the time. A time that passed in the `LATE_GRACE_MIN` before
 *   publication is told then too, rather than waiting almost a day.
 */
import { amritsarDate, type Day, observancesOn, rahaoVerses } from "@dh/core";

/** How long before publication an `at_time` alert's time can have passed and still be told at it. */
export const LATE_GRACE_MIN = 180;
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
  /** When the device registered (ISO): moments before it bring nothing. */
  createdAt?: string;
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

/** The zone's offset from UTC at `at`, in minutes, from 0 to 1439. */
function utcOffset(at: Date, timeZone: string): number {
  return mod(localMinutes(at, timeZone) - Math.floor(at.getTime() / 60_000), DAY_MIN);
}

/**
 * The last moment at or before `at` when the device's clock read `alert` (minutes past
 * midnight). Counting the minutes back on the clock is out by the change across a clock
 * change (00:00 in London on 29 Mar 2026 is 00:00Z, not 23:00Z), so the guess is moved by it;
 * the change is wrapped as a whole, so +11 to +12 (Norfolk Island) is an hour, not 23. A time
 * the clock skipped that night (01:30 in London) comes out an hour on, as calendars move it
 * (02:30), or as `at` if that is still to come.
 */
export function lastTime(alert: number, at: Date, timeZone: string): Date {
  const ago = mod(localMinutes(at, timeZone) - alert, DAY_MIN);
  const guess = new Date(at.getTime() - ago * 60_000);
  const shift = mod(utcOffset(at, timeZone) - utcOffset(guess, timeZone) + 720, DAY_MIN) - 720;
  return new Date(Math.min(guess.getTime() + shift * 60_000, at.getTime()));
}

/** The date at `at` on the device's own calendar, as YYYY-MM-DD. */
export function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(at);
}

/**
 * Whether `date` is yesterday's (or older) at `at`, both in Amritsar and on the device's
 * calendar, so an alert then must wait for a newer day. Either one alone isn't enough: at
 * 20:00 in London it is already tomorrow in Amritsar, and at 05:00 in Auckland Amritsar's
 * evening hasn't ended; both still get the newest day at their time.
 */
export function heldFor(date: string, at: Date, timeZone: string): boolean {
  return date < amritsarDate(at) && date < localDate(at, timeZone);
}

/** How long after its moment a device can still be sent the day: the cron runs every 15 minutes, seconds late. */
export const SEND_WITHIN_MIN = 30;

/**
 * When this device should hear about the day, or null if it shouldn't.
 * - `published`: at publication.
 * - `at_time`: at its time, if that came after publication and the day wasn't yesterday's
 *   by then; at publication, if its time came before it and was held for it (on this Amritsar
 *   date and this date on the phone) or came in the `LATE_GRACE_MIN` before it.
 * Rare gaps, accepted: on a late morning, a zone behind India whose time falls between the
 * usual publication and `LATE_GRACE_MIN` before the late one (Toronto about 19:16 to 20:10
 * on 8 Dec 2026, out at 23:10 there) misses that day; and
 * when clocks go back, a time within the change of Amritsar's midnight can skip one.
 */
export function alertMoment(
  d: AlertDevice,
  date: string,
  published: number,
  now: Date,
): number | null {
  if (d.alertMode === "published") return published;
  const alert = parseAlertTime(d.alertTime);
  if (alert === null) return null;
  const last = lastTime(alert, now, d.timeZone);
  if (last.getTime() >= published) return heldFor(date, last, d.timeZone) ? null : last.getTime();
  const held = amritsarDate(last) >= date && localDate(last, d.timeZone) >= date;
  return held || published - last.getTime() <= LATE_GRACE_MIN * 60_000 ? published : null;
}

/**
 * Devices among `devices` (those not yet told about `day`) to tell now: their moment has
 * come, in the last `SEND_WITHIN_MIN`, and after they registered. So turning alerts on in the
 * afternoon, or off and on again, brings nothing until the next moment, and a send Expo
 * refused isn't tried all day.
 */
export function dueNow<D extends AlertDevice>(
  devices: readonly D[],
  day: { date: string; publishedAt?: string },
  now: Date,
  withinMin = SEND_WITHIN_MIN,
): D[] {
  if (!day.publishedAt) return [];
  const published = Date.parse(day.publishedAt);
  return devices.filter((d) => {
    const moment = alertMoment(d, day.date, published, now);
    if (moment === null || (d.createdAt && moment < Date.parse(d.createdAt))) return false;
    return now.getTime() >= moment && now.getTime() - moment < withinMin * 60_000;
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
  late = false,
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
  // `late`: out after LATE_AFTER_IST, so the note readers waited for says why. Neutral: the
  // delay may be SGPC's, BaniDB's or ours, and "today" isn't today everywhere.
  const body = [occasion, late ? "Out later than usual" : null, text].filter(Boolean).join(" · ");
  return { title: "Sri Darbar Sahib Hukamnama", body };
}

/**
 * One queue message per Expo request's worth of devices. Devices that asked for calendar
 * days and those that didn't get separate messages, since their bodies differ.
 */
export function sendMessages(
  alert: AlertKind,
  day: Day,
  devices: readonly Pick<AlertDevice, "id" | "calendarDays">[],
  late = false,
): SendMessage[] {
  // Split by the device's choice only on a day that has a Sangrand or Gurpurab to name.
  const split = alert === "hukamnama" && calendarTitle(day.date) !== null;
  const groups = split
    ? [false, true].map((on) => ({
        text: alertText(alert, day, on, late),
        ids: devices.filter((d) => Boolean(d.calendarDays) === on).map((d) => d.id),
      }))
    : [{ text: alertText(alert, day, false, late), ids: devices.map((d) => d.id) }];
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
