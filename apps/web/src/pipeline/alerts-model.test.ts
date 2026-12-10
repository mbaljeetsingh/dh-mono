/**
 * The alert rule run as a simulation over four mornings: the poll calls `dueNow` the moment
 * a day is out and the cron every 15 minutes, a few seconds late. The consumer tells each
 * device each day once (its date only moves forward, device-store.ts), so the model marks a
 * device told as soon as it is due. Publication times differ every morning (03:00 to 10:00
 * IST; 8 Dec 2026's came at 09:40) and zones change their clocks, which the examples in
 * alerts.test.ts hold fixed.
 */
import fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { type AlertDevice, dueNow, localMinutes } from "./alerts.ts";

// Fixed seed in CI; FC_RUNS=5000 for a deep random run (fast-check prints the seed and counterexample on failure).
const deep = Number(process.env.FC_RUNS) || 0;
const fcParams = deep ? { numRuns: deep } : { seed: 1210, numRuns: 30 };
const timeout = deep ? 3_600_000 : undefined;

const MIN = 60_000;
const HOUR = 60 * MIN;
const mod = (n: number, m: number) => ((n % m) + m) % m;
const iso = (at: number) => new Date(at).toISOString();

interface SimDay {
  date: string;
  publishedAt: number;
}
interface Told {
  deviceId: number;
  date: string;
  at: number;
  by: "poll" | "cron";
}

/** Every alert sent, from the first publication to a day after the last. */
function simulate(
  days: readonly SimDay[],
  devices: readonly AlertDevice[],
  lateMs: number,
): Told[] {
  const events: { at: number; by: Told["by"] }[] = days.map((d) => ({
    at: d.publishedAt,
    by: "poll",
  }));
  const first = Math.floor(days[0]!.publishedAt / (15 * MIN)) * 15 * MIN;
  for (let t = first; t < days.at(-1)!.publishedAt + 26 * HOUR; t += 15 * MIN)
    events.push({ at: t + lateMs, by: "cron" as const });
  events.sort((a, b) => a.at - b.at);
  const last = new Map<number, string>();
  const log: Told[] = [];
  for (const e of events) {
    const day = days.filter((d) => d.publishedAt <= e.at).at(-1);
    if (!day) continue;
    const candidates = devices.filter((d) => !((last.get(d.id) ?? "") >= day.date));
    const due = dueNow(
      candidates,
      { date: day.date, publishedAt: iso(day.publishedAt) },
      new Date(e.at),
    );
    for (const d of due) {
      last.set(d.id, day.date);
      log.push({ deviceId: d.id, date: day.date, at: e.at, by: e.by });
    }
  }
  return log;
}

/** The date in Amritsar, and on the device's calendar, at that moment; written out again here. */
const amritsar = (at: number) => iso(at + 330 * MIN).slice(0, 10);
const local = (at: number, zone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(at));
/** The zone's offset from UTC at that moment, in minutes. */
const offset = (at: number, zone: string) =>
  mod(localMinutes(new Date(at), zone) - Math.floor(at / MIN) + 720, 1440) - 720;

/** What the log breaks of the promises, each named by its number. */
function broken(days: readonly SimDay[], devices: readonly AlertDevice[], log: readonly Told[]) {
  const out: string[] = [];
  const byId = new Map(devices.map((d) => [d.id, d]));
  for (const q of log) {
    const day = days.find((d) => d.date === q.date)!;
    const zone = byId.get(q.deviceId)!.timeZone;
    const what = `device ${q.deviceId} (${byId.get(q.deviceId)!.alertTime} ${zone}), ${q.date} by ${q.by} at ${iso(q.at)}`;
    // 1: never before it is out.
    if (q.at < day.publishedAt) out.push(`1 before publication: ${what}`);
    // 2: never yesterday's as today's: when it rings, the day is today's in Amritsar or on the
    // phone (a cron fire runs up to 15 minutes after the device's time, hence the slack).
    if (q.date < amritsar(q.at - 16 * MIN) && q.date < local(q.at - 16 * MIN, zone))
      out.push(`2 yesterday's: ${what}`);
  }
  return out;
}

const ZONES = [
  "Asia/Kolkata",
  "Asia/Kathmandu",
  "America/New_York",
  "America/Toronto",
  "Europe/London",
  "Australia/Lord_Howe",
  "Pacific/Chatham",
  "Pacific/Norfolk",
  "America/St_Johns",
  "Pacific/Kiritimati",
  "Pacific/Pago_Pago",
  "America/Santiago",
];
// Four mornings from each; most span a 2026 clock change (the US 8 Mar and 1 Nov, Europe 29
// Mar and 25 Oct, Lord Howe, Chatham, Norfolk and Santiago 5 Apr, Santiago 6 Sep, Chatham 27
// Sep, Lord Howe and Norfolk 4 Oct). 10 Jun and 1 Dec span none.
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

/** Seconds past midnight in Amritsar, 03:00 to 10:00. */
const publishTime = fc.integer({ min: 3 * 3600, max: 10 * 3600 });
/** Four mornings; regular ones within 2 hours of the one before. */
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
const device = fc.record({
  timeZone: fc.constantFrom(...ZONES),
  alertMode: fc.constantFrom<AlertDevice["alertMode"]>("at_time", "at_time", "published"),
  at: fc.oneof(fc.integer({ min: 0, max: 1439 }), fc.integer({ min: 0, max: 239 })), // the small hours, where clocks change
});
const scenario = (regular: boolean) =>
  fc
    .tuple(
      mornings(regular),
      fc.array(device, { minLength: 1, maxLength: 5 }),
      fc.integer({ min: 0, max: 50_000 }),
    )
    .map(([days, raw, lateMs]) => ({
      days,
      lateMs,
      devices: raw.map(({ at, ...d }, i): AlertDevice => ({
        ...d,
        id: i + 1,
        alertTime: `${two(Math.floor(at / 60))}:${two(at % 60)}`,
      })),
    }));

describe("alert scheduling over several mornings", () => {
  it(
    "1, 2: never before publication, never yesterday's as today's",
    () => {
      fc.assert(
        fc.property(scenario(false), ({ days, devices, lateMs }) => {
          expect(broken(days, devices, simulate(days, devices, lateMs))).toEqual([]);
        }),
        fcParams,
      );
    },
    timeout,
  );

  it(
    "3: tells every device about every regular morning, but across a clock change (accepted)",
    () => {
      fc.assert(
        fc.property(scenario(true), ({ days, devices, lateMs }) => {
          const log = simulate(days, devices, lateMs);
          const missed: string[] = [];
          for (const day of days)
            for (const d of devices) {
              const told = log.some((q) => q.deviceId === d.id && q.date === day.date);
              const published = d.alertMode === "published";
              const ok = published
                ? log.some(
                    (q) => q.deviceId === d.id && q.date === day.date && q.at === day.publishedAt,
                  )
                : told;
              const clocksChange =
                offset(day.publishedAt, d.timeZone) !==
                offset(day.publishedAt + 26 * HOUR, d.timeZone);
              if (!ok && !clocksChange)
                missed.push(
                  `device ${d.id} (${d.alertMode} ${d.alertTime} ${d.timeZone}) not told ${day.date}`,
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
