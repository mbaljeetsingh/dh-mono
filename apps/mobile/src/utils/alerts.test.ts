import { describe, expect, it, vi } from "vite-plus/test";

import {
  alertRoute,
  DEFAULT_ALERTS,
  formatTime,
  parseAlertPrefs,
  registration,
  shiftTime,
  syncAlerts,
  type AlertPrefs,
} from "./alerts.ts";

const device = {
  token: "ExponentPushToken[abcdefgh12]",
  platform: "ios" as const,
  timeZone: "Asia/Kolkata",
};
const on: AlertPrefs = { ...DEFAULT_ALERTS, enabled: true };

function fakeFetch(status = 204) {
  return vi.fn(
    async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(null, { status }),
  );
}

describe("parseAlertPrefs", () => {
  it("defaults when nothing is saved or it is damaged", () => {
    expect(parseAlertPrefs(undefined)).toEqual(DEFAULT_ALERTS);
    expect(parseAlertPrefs("{nope")).toEqual(DEFAULT_ALERTS);
  });
  it("keeps valid choices and drops bad ones", () => {
    const raw = JSON.stringify({
      enabled: true,
      mode: "at_time",
      time: "25:00",
      kathaReady: false,
    });
    expect(parseAlertPrefs(raw)).toEqual({
      enabled: true,
      mode: "at_time",
      time: "06:30",
      kathaReady: false,
      calendarDays: true,
    });
  });
});

describe("times", () => {
  it("steps by 15 minutes round the clock", () => {
    expect(shiftTime("05:00", 15)).toBe("05:15");
    expect(shiftTime("00:00", -15)).toBe("23:45");
    expect(shiftTime("23:45", 15)).toBe("00:00");
    expect(shiftTime("05:07", 15)).toBe("05:15");
  });
  it("reads as a 12-hour clock", () => {
    expect(formatTime("05:00")).toBe("5:00 AM");
    expect(formatTime("00:15")).toBe("12:15 AM");
    expect(formatTime("12:00")).toBe("12:00 PM");
    expect(formatTime("17:30")).toBe("5:30 PM");
  });
});

describe("registration", () => {
  it("sends the time only for at my time", () => {
    expect(registration(on, device)).toEqual({
      ...device,
      alertMode: "published",
      kathaReady: true,
      calendarDays: true,
    });
    expect(registration({ ...on, mode: "at_time", time: "04:30" }, device).alertTime).toBe("04:30");
  });
});

describe("syncAlerts", () => {
  it("registers, then sends nothing again until something changes", async () => {
    const fetch = fakeFetch();
    let sent: string | undefined;
    const run = (prefs: AlertPrefs) =>
      syncAlerts({
        fetch,
        origin: "https://hukamnama.app",
        prefs,
        device,
        sent,
        saveSent: (s) => (sent = s),
      });
    expect(await run(on)).toBe("registered");
    expect(fetch.mock.calls[0]![0]).toBe("https://hukamnama.app/api/devices");
    expect(fetch.mock.calls[0]![1]!.method).toBe("PUT");
    expect(await run(on)).toBe("unchanged");
    expect(await run({ ...on, kathaReady: false })).toBe("registered");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("unregisters once when turned off", async () => {
    const fetch = fakeFetch();
    let sent: string | undefined = "earlier";
    const run = () =>
      syncAlerts({
        fetch,
        origin: "https://x",
        prefs: DEFAULT_ALERTS,
        device,
        sent,
        saveSent: (s) => (sent = s),
      });
    expect(await run()).toBe("unregistered");
    expect(JSON.parse(fetch.mock.calls[0]![1]!.body as string)).toEqual({ token: device.token });
    expect(await run()).toBe("unchanged");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("throws on a refusal and remembers nothing, so the next launch tries again", async () => {
    let sent: string | undefined;
    await expect(
      syncAlerts({
        fetch: fakeFetch(429),
        origin: "https://x",
        prefs: on,
        device,
        sent,
        saveSent: (s) => (sent = s),
      }),
    ).rejects.toThrow("429");
    expect(sent).toBeUndefined();
  });

  it("still unregisters a phone whose registration was never answered", async () => {
    let sent: string | undefined;
    const run = (prefs: AlertPrefs, fetch: typeof globalThis.fetch) =>
      syncAlerts({
        fetch,
        origin: "https://x",
        prefs,
        device,
        sent,
        saveSent: (s) => (sent = s),
      });
    const lost = () => Promise.reject(new Error("connection lost"));
    await expect(run(on, lost)).rejects.toThrow("connection lost");
    expect(await run(DEFAULT_ALERTS, fakeFetch())).toBe("unregistered");
  });
});

describe("alertRoute", () => {
  it("opens Today for the newest day or a newer one, else that day", () => {
    expect(alertRoute("2026-12-03", "2026-12-03", "2026-12-03")).toBe("/");
    expect(alertRoute("2026-12-04", "2026-12-03", "2026-12-03")).toBe("/");
    expect(alertRoute("2026-11-30", "2026-12-03", "2026-12-03")).toBe("/day/2026-11-30");
    expect(alertRoute(undefined, "2026-12-03", "2026-12-03")).toBe("/");
  });
  it("opens yesterday's alert as yesterday on a phone last opened yesterday", () => {
    // Today would refresh to the 6th the moment it opened.
    expect(alertRoute("2026-12-05", "2026-12-05", "2026-12-06")).toBe("/day/2026-12-05");
    expect(alertRoute("2026-12-06", "2026-12-05", "2026-12-06")).toBe("/");
  });
});
