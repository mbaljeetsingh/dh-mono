/**
 * The alert producers run as a simulation over several mornings: the poll's publish sweep
 * (dueAtPublish, crons/poll-hukamnama.ts) and the 15-minute cron (dueInWindow,
 * crons/alerts-at-time.ts), with candidates() leaving out devices the consumer has already
 * marked told for that date. Publication times differ every morning, crons fire a little
 * late, and zones change their clocks, which the examples in alerts.test.ts hold fixed.
 * Late mornings are in: one can come out up to 7 hours later than the one before.
 */
import fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  type AlertDevice,
  alertInWindow,
  dueAtPublish,
  dueInWindow,
  localMinutes,
  parseAlertTime,
  windowStart,
} from "./alerts.ts";

// Fixed seed in CI; FC_RUNS=5000 for a deep random run (fast-check prints the seed and counterexample on failure).
const deep = Number(process.env.FC_RUNS) || 0;
const fcParams = deep ? { numRuns: deep } : { seed: 1209, numRuns: 30 };
// A deep run outlasts the default 5 s.
const timeout = deep ? 3_600_000 : undefined;

const MIN = 60_000;
const HOUR = 60 * MIN;
const FRESH_MS = 23 * HOUR;
const mod = (n: number, m: number) => ((n % m) + m) % m;

interface SimDay {
  date: string;
  publishedAt: number;
}
interface Queued {
  deviceId: number;
  date: string;
  at: number;
  source: "publish" | "window";
}
interface SimOptions {
  /** How late every 15-minute cron fires: Cloudflare runs them seconds after the quarter hour. */
  lateMs?: number;
  /**
   * How long after it is queued the consumer marks a device told (lastHukamnamaDate), when
   * candidates() stops returning it. Infinity: the consumer never catches up, so every repeat
   * a producer makes reaches the queue.
   */
  lagMs?: number;
  /** Which runs first when a publication and a cron fire land on the same millisecond. */
  publishFirst?: boolean;
}

/** Every alert the producers queue, from the first publication to a day after the last. */
function simulate(
  days: readonly SimDay[],
  devices: readonly AlertDevice[],
  { lateMs = 0, lagMs = 30_000, publishFirst = false }: SimOptions = {},
): Queued[] {
  const events: { at: number; publish?: SimDay }[] = days.map((d) => ({
    at: d.publishedAt,
    publish: d,
  }));
  const end = days.at(-1)!.publishedAt + 24 * HOUR;
  for (let t = windowStart(days[0]!.publishedAt).getTime(); t < end; t += 15 * MIN)
    events.push({ at: t + lateMs });
  const rank = (e: { publish?: SimDay }) => ((e.publish !== undefined) === publishFirst ? 0 : 1);
  events.sort((a, b) => a.at - b.at || rank(a) - rank(b));

  const log: Queued[] = [];
  const candidates = (date: string, now: number) =>
    devices.filter(
      (d) => !log.some((q) => q.deviceId === d.id && q.date === date && q.at + lagMs <= now),
    );
  let current: SimDay | undefined; // what today.json holds
  for (const e of events) {
    let due: AlertDevice[];
    if (e.publish) {
      current = e.publish;
      due = dueAtPublish(candidates(current.date, e.at), asDay(current));
    } else if (current) {
      due = dueInWindow(candidates(current.date, e.at), asDay(current), e.at, true);
    } else continue;
    const source = e.publish ? "publish" : "window";
    for (const d of due) log.push({ deviceId: d.id, date: current.date, at: e.at, source });
  }
  return log;
}

/** The zone's offset from UTC at that moment, in minutes. */
const offset = (at: number, zone: string) =>
  mod(localMinutes(new Date(at), zone) - Math.floor(at / MIN), 1440);
const iso = (at: number) => new Date(at).toISOString();
const asDay = (d: SimDay) => ({ date: d.date, publishedAt: iso(d.publishedAt) });
/** The date in Amritsar, and on the device's calendar, at that moment; written out again here. */
const amritsar = (at: number) => iso(at + 330 * MIN).slice(0, 10);
const local = (at: number, zone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(at));
/**
 * When the device's alert time last came at or before `at`: `ago` minutes back on its
 * clock, or up to an hour either side of that across a clock change. A time the clock skipped
 * that night counts as the jump (or `at`, if it's still to come).
 */
const lastAt = (d: AlertDevice, at: number, ago: number) => {
  const alert = parseAlertTime(d.alertTime)!;
  const found = [-60, -45, -30, 0, 30, 45, 60]
    .map((shift) => at - (ago + shift) * MIN)
    .filter((t) => t <= at && localMinutes(new Date(t), d.timeZone) === alert);
  if (found.length) return Math.max(...found);
  const guess = at - ago * MIN;
  const jump = mod(offset(at, d.timeZone) - offset(guess, d.timeZone) + 720, 1440) - 720;
  return Math.min(guess + jump * MIN, at);
};
/** The day is yesterday's (or older) both in Amritsar and on the device's calendar. */
const yesterdays = (date: string, at: number, zone: string) =>
  date < amritsar(at) && date < local(at, zone);

/**
 * Why a device was queued twice for one day, or null when nothing explains it.
 * - "clocks went back": the repeated autumn hour matches the alert time again (alertInWindow
 *   leaves it to the consumer's per-day dedupe).
 * - "next morning": told at publication because its time had just passed or was held for it,
 *   then its time comes round again before the next day is out (as soon as 13 hours on: held
 *   at 00:00 IST, out at 10:00, an hour lost to a clock change); the consumer marked it told
 *   hours before.
 */
function whyTwice(first: Queued, later: Queued, device: AlertDevice) {
  const zone = device.timeZone;
  if (mod(offset(later.at, zone) - offset(first.at, zone) + 720, 1440) - 720 < 0)
    return "clocks went back";
  if (first.source === "publish" && later.at - first.at >= 12 * HOUR) return "next morning";
  return null;
}

/** What the log breaks of the repo's promises, each named by its number. */
function broken(
  days: readonly SimDay[],
  devices: readonly AlertDevice[],
  log: readonly Queued[],
  opts: SimOptions,
): string[] {
  const out: string[] = [];
  const index = new Map(days.map((d, i) => [d.date, i]));
  const byId = new Map(devices.map((d) => [d.id, d]));
  for (const q of log) {
    const i = index.get(q.date)!;
    const published = days[i]!.publishedAt;
    const next = days[i + 1]?.publishedAt ?? Infinity;
    const what = `device ${q.deviceId}, ${q.date} by ${q.source} at ${iso(q.at)}`;
    if (q.at < published) out.push(`1 before publication: ${what}`);
    // The cron decides by the device's time in its window, which must come after publication.
    const time =
      q.source === "window" ? alertInWindow(byId.get(q.deviceId)!, windowStart(q.at)) : null;
    if (q.source === "window" && !(time && time.getTime() >= published))
      out.push(`1 time before publication: ${what}`);
    if (time && yesterdays(q.date, time.getTime(), byId.get(q.deviceId)!.timeZone))
      out.push(`6 yesterday's as today's: ${what}`);
    // The cron's own window, not when it fired: a fire seconds late is still that window's.
    const scheduled = q.source === "window" ? windowStart(q.at).getTime() : q.at;
    if (scheduled - published >= FRESH_MS) out.push(`2 stale (23 h): ${what}`);
    if (q.at > next) out.push(`2 stale (next day out): ${what}`);
    if (q.source === "publish" && q.at !== published) out.push(`5 not the current day: ${what}`);
  }
  const firsts = new Map<string, Queued>();
  for (const q of log) {
    const key = `${q.deviceId} ${q.date}`;
    const first = firsts.get(key);
    if (!first) {
      firsts.set(key, q);
      continue;
    }
    const why = whyTwice(first, q, byId.get(q.deviceId)!);
    if (!why || (why === "next morning" && opts.lagMs !== Infinity))
      out.push(
        `3 twice (${why ?? "unexplained"}): device ${q.deviceId}, ${q.date} at ${iso(first.at)} and ${iso(q.at)}`,
      );
  }
  return out;
}

// A fixed list: Intl.supportedValuesOf varies with the ICU build. Half-hour and 45-minute
// offsets, Lord Howe's 30-minute DST, +14 and -11, and southern-hemisphere DST.
const ZONES = [
  "Asia/Kolkata",
  "Asia/Kathmandu",
  "America/New_York",
  "Europe/London",
  "Australia/Lord_Howe",
  "Pacific/Chatham",
  "America/St_Johns",
  "Pacific/Kiritimati",
  "Pacific/Pago_Pago",
  "America/Santiago",
];
// Four mornings from each. Most span a 2026 clock change: the US 8 Mar and 1 Nov, Europe 29 Mar
// and 25 Oct, Lord Howe, Chatham and Santiago 5 Apr, Santiago 6 Sep, Chatham 27 Sep, Lord Howe
// 4 Oct. 10 Jun and 1 Dec span none.
const STARTS = [
  "2026-03-06",
  "2026-03-27",
  "2026-04-03",
  "2026-09-04",
  "2026-09-25",
  "2026-10-02",
  "2026-10-23",
  "2026-10-30",
  "2026-06-10",
  "2026-12-01",
];
const addDays = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 24 * HOUR).toISOString().slice(0, 10);

/** Seconds past midnight in Amritsar, 03:00 to 10:00 (8 Dec 2026's came out at 09:40); often just after a quarter hour, where a late cron fire lands after it. */
const publishTime = fc
  .tuple(
    fc.integer({ min: 0, max: 27 }),
    fc.oneof(fc.integer({ min: 0, max: 59 }), fc.integer({ min: 0, max: 899 })),
  )
  .map(([quarter, s]) => 3 * 3600 + quarter * 900 + s);

/** Four mornings; regular ones come out within 2 hours of the one before (22 to 26 hours apart). */
const mornings = (regular: boolean) =>
  fc
    .record({
      start: fc.constantFrom(...STARTS),
      times: fc.array(publishTime, { minLength: 4, maxLength: 4 }),
    })
    .map(({ start, times }) => {
      let prev: number | undefined;
      return times.map((t, i): SimDay => {
        if (regular && prev !== undefined) t = Math.min(Math.max(t, prev - 7200), prev + 7200);
        prev = t;
        const date = addDays(start, i);
        return { date, publishedAt: Date.parse(`${date}T00:00:00+05:30`) + t * 1000 };
      });
    });

const two = (n: number) => String(n).padStart(2, "0");
const minuteOfDay = (hours: fc.Arbitrary<number>) =>
  fc
    .tuple(
      hours,
      fc.oneof(fc.integer({ min: 0, max: 59 }), fc.constantFrom(0, 1, 14, 15, 29, 30, 44, 45, 59)),
    )
    .map(([h, m]) => h * 60 + m);
const device = fc.record({
  timeZone: fc.constantFrom(...ZONES),
  alertMode: fc.constantFrom<AlertDevice["alertMode"]>("at_time", "at_time", "published"),
  time: fc.oneof(
    minuteOfDay(fc.integer({ min: 0, max: 23 })).map((at) => ({ at })),
    // The small hours, where clocks change.
    minuteOfDay(fc.integer({ min: 0, max: 3 })).map((at) => ({ at })),
    // Minutes from the first publication on the device's clock: where the publish sweep and
    // the window cron meet, and LATE_GRACE_MIN's edge.
    fc
      .oneof(fc.integer({ min: -200, max: 20 }), fc.constantFrom(-181, -180, -179, 0, 1, 14, 15))
      .map((fromPublish) => ({ fromPublish })),
  ),
});
const options = fc.record({
  lateMs: fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 50_000 })),
  lagMs: fc.oneof(fc.integer({ min: 1000, max: 120_000 }), fc.constant(Infinity)),
  publishFirst: fc.boolean(),
});

/** Four mornings, up to five devices, and how the crons and the consumer run. */
const scenario = (regular: boolean) =>
  fc
    .tuple(mornings(regular), fc.array(device, { minLength: 1, maxLength: 5 }), options)
    .map(([days, raw, opts]) => {
      const first = new Date(days[0]!.publishedAt);
      const devices = raw.map(({ time, ...d }, i): AlertDevice => {
        const at =
          "at" in time ? time.at : mod(localMinutes(first, d.timeZone) + time.fromPublish, 1440);
        return { ...d, id: i + 1, alertTime: `${two(Math.floor(at / 60))}:${two(at % 60)}` };
      });
      return { days, devices, opts };
    });

/**
 * An "at my time" device whose time falls in the publication's window on a night its clocks
 * jump forward in that window, whose cron ran before the day was out: the miss pinned below
 * ("skipped in spring"), set aside here so the property still guards every other morning.
 */
function springsForwardUnseen(day: SimDay, d: AlertDevice, opts: SimOptions) {
  const start = windowStart(day.publishedAt).getTime();
  if (d.alertMode !== "at_time" || !alertInWindow(d, new Date(start))) return false;
  const fired = start + (opts.lateMs ?? 0);
  const cronFirst = fired < day.publishedAt || (fired === day.publishedAt && !opts.publishFirst);
  const jump = mod(offset(start + 15 * MIN, d.timeZone) - offset(start, d.timeZone), 1440);
  return cronFirst && jump > 0 && jump < 720;
}

describe("alert scheduling over several mornings", () => {
  it(
    "1, 2, 3, 5, 6: never early, never stale, once a day but for the known repeats, never yesterday's",
    () => {
      fc.assert(
        fc.property(scenario(false), ({ days, devices, opts }) => {
          expect(broken(days, devices, simulate(days, devices, opts), opts)).toEqual([]);
        }),
        fcParams,
      );
    },
    timeout,
  );

  it(
    "4: tells every device about every regular morning: at publication if its time was held or just passed",
    () => {
      fc.assert(
        fc.property(scenario(true), ({ days, devices, opts }) => {
          const log = simulate(days, devices, opts);
          expect(broken(days, devices, log, opts)).toEqual([]);
          const missed: string[] = [];
          for (const day of days)
            for (const d of devices) {
              const told = log.filter((q) => q.deviceId === d.id && q.date === day.date);
              const atPublish = told[0]?.source === "publish" && told[0].at === day.publishedAt;
              // "published" devices, and "at my time" ones whose time came round in the
              // LATE_GRACE_MIN (180) before publication, by the device's clock, or was held for
              // it: it came on this Amritsar date, when the day before was yesterday's on the
              // device's calendar too.
              const ago = mod(
                localMinutes(new Date(day.publishedAt), d.timeZone) - parseAlertTime(d.alertTime)!,
                1440,
              );
              const last = lastAt(d, day.publishedAt, ago);
              const held = amritsar(last) === day.date && local(last, d.timeZone) >= day.date;
              const ok =
                d.alertMode === "published" || ago <= 180 || held ? atPublish : told.length > 0;
              if (!ok && !springsForwardUnseen(day, d, opts))
                missed.push(
                  `device ${d.id} (${d.alertMode} ${d.alertTime} ${d.timeZone}) not told ${day.date} when due`,
                );
            }
          expect(missed).toEqual([]);
        }),
        fcParams,
      );
    },
    timeout,
  );
});

const day = (date: string, publishedAt: string): SimDay => ({
  date,
  publishedAt: Date.parse(publishedAt),
});
const at = (alertTime: string, timeZone: string): AlertDevice => ({
  id: 1,
  timeZone,
  alertMode: "at_time",
  alertTime,
});
const told = (log: Queued[]) => log.map((q) => [q.date, iso(q.at), q.source]);

describe("known repeats and misses", () => {
  it("queues the autumn's repeated hour twice, an hour apart, for the consumer to absorb", () => {
    // 1 Nov 2026, New York: 01:05 EDT (05:05Z), then 01:05 EST (06:05Z).
    const days = [day("2026-11-01", "2026-10-31T23:30:00Z")];
    const ny = at("01:05", "America/New_York");
    expect(told(simulate(days, [ny], { lagMs: Infinity }))).toEqual([
      ["2026-11-01", "2026-11-01T05:00:00.000Z", "window"],
      ["2026-11-01", "2026-11-01T06:00:00.000Z", "window"],
    ]);
    // An hour on, the first has long been marked sent, so candidates() leaves it out.
    expect(simulate(days, [ny], { lagMs: 30_000 })).toHaveLength(1);
  });

  // Out at 04:30:10 IST; the 04:30 window's cron fires 20 s late, after it. dueAtPublish takes
  // the 04:40 device because "that window's cron ran at its start, before the day was out"; the
  // cron, run after it, leaves out the devices the sweep took (dueInWindow).
  it("queues a device once when a late cron fire follows the publication in its window", () => {
    const days = [day("2026-12-02", "2026-12-01T23:00:10Z")];
    const log = simulate(days, [at("04:40", "Asia/Kolkata")], { lateMs: 20_000, lagMs: 30_000 });
    expect(told(log)).toEqual([["2026-12-02", "2026-12-01T23:00:10.000Z", "publish"]]);
  });

  it("leaves a time before publication in its window to the publish sweep, however late the cron", () => {
    // Out at 04:30:10 IST; the 04:30 window's cron fires after it, and must not take 04:30.
    const days = [day("2026-12-02", "2026-12-01T23:00:10Z")];
    const log = simulate(days, [at("04:30", "Asia/Kolkata")], { lateMs: 20_000, lagMs: Infinity });
    expect(told(log)).toEqual([["2026-12-02", "2026-12-01T23:00:10.000Z", "publish"]]);
  });

  // 29 Mar 2026, London: 01:00 GMT becomes 02:00 BST, inside the 00:45Z window (06:15 IST),
  // whose cron runs at 00:45:00, before the day is out. Out at 00:45:01Z,
  // dueAtPublish counts 15 local minutes to the window's end, but on the device's clock the
  // window runs to 02:00, so a 01:00 to 01:59 alert falls in neither; its next 01:00 is more
  // than 23 hours on, so the day is never sent. Every European zone changes at 01:00Z, so
  // this is any of them on that Sunday, for alerts in the skipped hour.
  it.fails("tells a device whose alert is in the hour skipped in spring, in the window it was published in", () => {
    const days = [day("2026-03-29", "2026-03-29T00:45:01Z")];
    expect(simulate(days, [at("01:00", "Europe/London")])).toHaveLength(1);
  });
});

describe("late mornings", () => {
  // 2 Dec out at 09:00 IST, 28 hours after 1 Dec. At 05:30 on 2 Dec the newest is 1 Dec,
  // yesterday's in Amritsar and on the phone, so the 05:30 alert is held for 2 Dec.
  const late = [
    day("2026-12-01", "2026-11-30T23:30:00Z"),
    day("2026-12-02", "2026-12-02T03:30:00Z"),
  ];
  const kolkata = at("05:30", "Asia/Kolkata");

  it("tells a device whose time came before a late day at its publication", () => {
    const log = simulate([...late, day("2026-12-03", "2026-12-02T23:30:00Z")], [kolkata]);
    expect(told(log)).toEqual([
      ["2026-12-01", "2026-12-01T00:00:00.000Z", "window"],
      ["2026-12-02", "2026-12-02T03:30:00.000Z", "publish"],
      ["2026-12-03", "2026-12-03T00:00:00.000Z", "window"],
    ]);
  });

  it("never sends the late day again the next morning while the new one isn't out", () => {
    // 3 Dec out at 06:00 IST: at 05:30 the newest is still 2 Dec, held again, told at 06:00.
    const log = simulate([...late, day("2026-12-03", "2026-12-03T00:30:00Z")], [kolkata]);
    expect(told(log)).toEqual([
      ["2026-12-01", "2026-12-01T00:00:00.000Z", "window"],
      ["2026-12-02", "2026-12-02T03:30:00.000Z", "publish"],
      ["2026-12-03", "2026-12-03T00:30:00.000Z", "publish"],
    ]);
  });
});
