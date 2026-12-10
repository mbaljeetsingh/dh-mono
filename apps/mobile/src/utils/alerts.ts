/**
 * Push alerts (blueprint screens 3 and 16): what the person chose, and keeping the server's
 * copy of it in step. The server (apps/web, `/api/devices`) holds one row per phone, keyed by
 * its Expo push token; there is no account.
 *
 * Plain TypeScript (no React Native imports) so it's tested with `vp test`.
 */

export type AlertMode = "published" | "at_time";

export type AlertPrefs = {
  enabled: boolean;
  /** As soon as the Hukamnama is published, or every day at `time` on the phone's clock. */
  mode: AlertMode;
  /** 24-hour HH:MM. */
  time: string;
  kathaReady: boolean;
  /** Name the day's Sangrand or Gurpurab in the morning alert's body. */
  calendarDays: boolean;
};

export const DEFAULT_ALERTS: AlertPrefs = {
  enabled: false,
  mode: "published",
  // After a normal morning's publication (05:46–06:00 IST in Dec 2026), so a new reader's
  // "At my time" in India usually brings today's at the time they chose.
  time: "06:30",
  kathaReady: true,
  calendarDays: true,
};

/** The alerts cron runs every 15 minutes, so a finer time would only look more precise. */
export const TIME_STEP_MIN = 15;

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Saved choices, with anything missing or damaged put back to its default. */
export function parseAlertPrefs(raw: string | undefined): AlertPrefs {
  let saved: Partial<AlertPrefs> = {};
  try {
    saved = raw ? (JSON.parse(raw) as Partial<AlertPrefs>) : {};
  } catch {
    // A damaged value is not worth a crash: the defaults stand.
  }
  return {
    enabled: typeof saved.enabled === "boolean" ? saved.enabled : DEFAULT_ALERTS.enabled,
    mode: saved.mode === "at_time" ? "at_time" : "published",
    time:
      typeof saved.time === "string" && TIME.test(saved.time) ? saved.time : DEFAULT_ALERTS.time,
    kathaReady:
      typeof saved.kathaReady === "boolean" ? saved.kathaReady : DEFAULT_ALERTS.kathaReady,
    calendarDays:
      typeof saved.calendarDays === "boolean" ? saved.calendarDays : DEFAULT_ALERTS.calendarDays,
  };
}

/** `time` moved by `minutes`, round the clock, landing on the step. */
export function shiftTime(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number) as [number, number];
  const total = Math.round((h * 60 + m + minutes) / TIME_STEP_MIN) * TIME_STEP_MIN;
  const wrapped = ((total % 1440) + 1440) % 1440;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(wrapped / 60))}:${pad(wrapped % 60)}`;
}

/** "05:00" as "5:00 AM". */
export function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number) as [number, number];
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** The body `PUT /api/devices` takes (RegisterDevice in apps/web/src/pipeline/devices.ts). */
export type Registration = {
  token: string;
  platform: "ios" | "android";
  timeZone: string;
  alertMode: AlertMode;
  alertTime?: string;
  kathaReady: boolean;
  /** Name the day's Sangrand or Gurpurab in the morning alert's body. */
  calendarDays: boolean;
};

export function registration(
  prefs: AlertPrefs,
  device: { token: string; platform: "ios" | "android"; timeZone: string },
): Registration {
  return {
    ...device,
    alertMode: prefs.mode,
    ...(prefs.mode === "at_time" ? { alertTime: prefs.time } : {}),
    kathaReady: prefs.kathaReady,
    calendarDays: prefs.calendarDays,
  };
}

export type SyncResult = "registered" | "unregistered" | "unchanged";

/**
 * Brings the server's row for this phone in line with `prefs`. Each write is remembered
 * (`sent`), so launching the app again sends nothing unless something changed: the
 * server allows 30 writes an hour per IP, and a time zone or token changes rarely.
 * Throws when the server can't be reached or refuses, so the caller can say so.
 */
export async function syncAlerts(deps: {
  fetch: typeof fetch;
  origin: string;
  prefs: AlertPrefs;
  device: { token: string; platform: "ios" | "android"; timeZone: string };
  sent: string | undefined;
  saveSent: (sent: string | undefined) => void;
}): Promise<SyncResult> {
  const { fetch, origin, prefs, device } = deps;
  const url = `${origin}/api/devices`;
  if (!prefs.enabled) {
    if (!deps.sent) return "unchanged";
    const res = await fetch(url, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: device.token }),
    });
    if (!res.ok && res.status !== 404) throw new Error(`server answered ${res.status}`);
    deps.saveSent(undefined);
    return "unregistered";
  }
  const body = JSON.stringify(registration(prefs, device));
  const key = `${origin} ${body}`;
  if (deps.sent === key) return "unchanged";
  // Noted before it's sent: the server may keep it though its answer is lost, and turning
  // alerts off must then still remove this phone.
  deps.saveSent("unconfirmed");
  const res = await fetch(url, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body,
  });
  if (!res.ok) {
    deps.saveSent(deps.sent);
    throw new Error(`server answered ${res.status}`);
  }
  deps.saveSent(key);
  return "registered";
}

/**
 * Where tapping an alert goes: Today when it is for the newest day (or a newer one the phone
 * hasn't fetched yet), otherwise that day's own page. The newest is the later of the day the
 * phone holds as today and Amritsar's date: the tap refreshes Today, so a phone last opened
 * yesterday would otherwise send yesterday's alert to Today, which then shows today's.
 */
export function alertRoute(
  date: unknown,
  today: string,
  amritsarToday: string,
): "/" | `/day/${string}` {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "/";
  const newest = amritsarToday > today ? amritsarToday : today;
  return date >= newest ? "/" : `/day/${date}`;
}
