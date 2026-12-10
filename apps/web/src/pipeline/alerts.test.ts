import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json";
import { describe, expect, it } from "vite-plus/test";

import {
  type AlertDevice,
  alertText,
  calendarTitle,
  dueNow,
  lastTime,
  rahaoLine,
  sendMessages,
} from "./alerts.ts";

const day = parseDay(fixture);
const at = (alertTime: string, timeZone: string, id = 1): AlertDevice => ({
  id,
  timeZone,
  alertMode: "at_time",
  alertTime,
});
const utc = (iso: string) => new Date(iso);

const ids = (devices: AlertDevice[], day: { date: string; publishedAt?: string }, now: string) =>
  dueNow(devices, day, utc(now)).map((d) => d.id);

describe("dueNow", () => {
  const dec2 = { date: "2026-12-02", publishedAt: "2026-12-01T23:00:00Z" }; // 04:30 IST, 18:00 New York

  it("tells published devices in the half hour after publication, and nobody before it", () => {
    const published: AlertDevice = {
      id: 1,
      timeZone: "America/New_York",
      alertMode: "published",
      alertTime: null,
    };
    expect(ids([published], dec2, "2026-12-01T23:00:00Z")).toEqual([1]);
    expect(ids([published], dec2, "2026-12-01T23:29:00Z")).toEqual([1]); // a retry
    expect(ids([published], dec2, "2026-12-01T23:30:00Z")).toEqual([]);
    expect(ids([published], dec2, "2026-12-01T22:59:00Z")).toEqual([]);
    expect(ids([published], { date: "2026-12-02" }, "2026-12-02T00:00:00Z")).toEqual([]);
  });

  it("tells an at-time device once its time has come after publication", () => {
    const device = [at("07:00", "Asia/Kolkata")];
    expect(ids(device, dec2, "2026-12-02T01:29:00Z")).toEqual([]); // 06:59 IST
    expect(ids(device, dec2, "2026-12-02T01:30:40Z")).toEqual([1]); // 07:00 IST, cron 40 s late
    expect(ids(device, dec2, "2026-12-02T01:59:00Z")).toEqual([1]); // 29 minutes on, a retry
    expect(ids(device, dec2, "2026-12-02T02:00:00Z")).toEqual([]); // past the half hour
  });

  it("at publication, tells devices held for it and those whose time just passed", () => {
    const devices: AlertDevice[] = [
      at("04:00", "Asia/Kolkata", 2), // 30 min ago, held for it: told now
      at("04:30", "Asia/Kolkata", 3), // this minute
      at("07:00", "Asia/Kolkata", 4), // later today
      at("07:00", "America/New_York", 5), // 11 hours ago: waits for tomorrow 07:00
      at("15:00", "America/New_York", 6), // 3 hours ago: just inside the grace
      at("14:59", "America/New_York", 7), // just outside it
    ];
    expect(ids(devices, dec2, "2026-12-01T23:00:00Z")).toEqual([2, 3, 6]);
  });

  it("holds an alert whose time comes when the newest day is yesterday's in Amritsar and on the phone", () => {
    // 7 Dec, out at 05:48 IST. Each device's time, the night before 8 Dec is out.
    const dec7 = { date: "2026-12-07", publishedAt: "2026-12-07T00:18:00Z" };
    // 01:00 on 8 Dec in Amritsar: 7 Dec is yesterday's there. Held for 8 Dec.
    expect(ids([at("01:00", "Asia/Kolkata")], dec7, "2026-12-07T19:30:00Z")).toEqual([]);
    // 05:30 on 8 Dec in Sydney, 00:00 in Amritsar: yesterday's in both. Held.
    expect(ids([at("05:30", "Australia/Sydney")], dec7, "2026-12-07T18:30:00Z")).toEqual([]);
    // 20:00 on 7 Dec in London, 01:30 on 8 Dec in Amritsar: still 7 Dec on the phone. Sent.
    expect(ids([at("20:00", "Europe/London")], dec7, "2026-12-07T20:00:00Z")).toEqual([1]);
    // 05:00 on 8 Dec in Auckland, 21:30 on 7 Dec in Amritsar: 7 Dec is still Amritsar's. Sent.
    expect(ids([at("05:00", "Pacific/Auckland")], dec7, "2026-12-07T16:00:00Z")).toEqual([1]);
  });

  it("on a late morning, tells every device held for it as it comes out", () => {
    // 8 Dec 2026, out at 09:40 IST.
    const dec8 = { date: "2026-12-08", publishedAt: "2026-12-08T04:10:00Z" };
    const devices = [
      at("01:00", "Asia/Kolkata", 1),
      at("05:30", "Asia/Kolkata", 2),
      at("00:10", "Europe/London", 3), // 05:40 IST, 8 Dec in London too
      at("05:30", "Australia/Sydney", 4), // 00:00 IST
      at("20:00", "Europe/London", 5), // 7 Dec in London: had 7 Dec, waits for its time
      at("05:00", "Australia/Sydney", 6), // 23:30 IST on 7 Dec: had 7 Dec
      at("19:00", "America/Toronto", 7), // 05:30 IST but 7 Dec in Toronto: misses 8 Dec (accepted)
    ];
    expect(ids(devices, dec8, "2026-12-08T04:10:00Z")).toEqual([1, 2, 3, 4]);
  });

  it("finds when a device's time last came across a clock change", () => {
    // London, 29 Mar 2026: 00:00 came at 00:00Z, before 01:00 GMT became 02:00 BST.
    expect(lastTime(0, utc("2026-03-29T02:17:00Z"), "Europe/London")).toEqual(
      utc("2026-03-29T00:00:00Z"),
    );
    // Norfolk Island, 4 Oct 2026: +11 becomes +12 at 02:00; 01:30 came at 14:30Z the day before.
    expect(lastTime(90, utc("2026-10-04T00:20:00Z"), "Pacific/Norfolk")).toEqual(
      utc("2026-10-03T14:30:00Z"),
    );
    // A time the clock skipped (01:30 in London that night) moves an hour on, to 02:30 BST.
    expect(lastTime(90, utc("2026-03-29T02:17:00Z"), "Europe/London")).toEqual(
      utc("2026-03-29T01:30:00Z"),
    );
  });

  it("brings nothing for a moment before the device registered", () => {
    // Turned on at 15:00 IST with 07:00 chosen, or turned off and on again: tomorrow's 07:00.
    const late: AlertDevice = { ...at("07:00", "Asia/Kolkata"), createdAt: "2026-12-02T09:30:00Z" };
    expect(ids([late], dec2, "2026-12-02T09:45:00Z")).toEqual([]);
    const early: AlertDevice = {
      ...at("07:00", "Asia/Kolkata"),
      createdAt: "2026-12-02T01:00:00Z",
    };
    expect(ids([early], dec2, "2026-12-02T01:30:00Z")).toEqual([1]);
  });

  it("ignores a bad time", () => {
    expect(ids([at("7:00", "Asia/Kolkata")], dec2, "2026-12-02T05:00:00Z")).toEqual([]);
  });
});

describe("messages", () => {
  it("leads with the Rahao line", () => {
    expect(rahaoLine(day)).toBe("ਸੰਤਹੁ ਰਾਮਦਾਸ ਸਰੋਵਰੁ ਨੀਕਾ ॥");
  });

  it("batches devices 100 to a message", () => {
    const ids = Array.from({ length: 250 }, (_, i) => i + 1);
    const messages = sendMessages(
      "hukamnama",
      day,
      ids.map((id) => ({ id })),
    );
    expect(messages.map((m) => m.deviceIds.length)).toEqual([100, 100, 50]);
    expect(messages.flatMap((m) => m.deviceIds)).toEqual(ids);
    expect(messages[0]).toMatchObject({
      type: "send",
      alert: "hukamnama",
      date: day.date,
      title: "Sri Darbar Sahib Hukamnama",
      body: "ਸੰਤਹੁ ਰਾਮਦਾਸ ਸਰੋਵਰੁ ਨੀਕਾ ॥",
    });
    expect(sendMessages("katha", day, [])).toEqual([]);
  });

  it("names Sri Darbar Sahib in the Katha alert, with the raag and Ang", () => {
    expect(alertText("katha", day)).toEqual({
      title: "Sri Darbar Sahib Katha",
      body: `Today's Katha is ready to follow verse by verse: ${day.shabad.raag.english}, Ang ${day.shabad.ang}.`,
    });
  });

  it("names a Sangrand or Gurpurab from SGPC's Jantri, and nothing else", () => {
    expect(calendarTitle("2026-12-16")).toBe("Poh Sangrand");
    expect(calendarTitle("2026-04-07")).toBe("Parkash Gurpurab of Sri Guru Tegh Bahadur Sahib Ji");
    expect(calendarTitle("2026-12-01")).toBeNull();
    // Masya alone is not named.
    expect(calendarTitle("2027-01-07")).toBeNull();
  });

  it("puts the day's name in the alert only for devices that asked for it", () => {
    const sangrand = { ...day, date: "2026-12-16" };
    const messages = sendMessages("hukamnama", sangrand, [
      { id: 1, calendarDays: true },
      { id: 2, calendarDays: false },
      { id: 3, calendarDays: true },
    ]);
    expect(messages.map((m) => [m.title, m.body, m.deviceIds])).toEqual([
      ["Sri Darbar Sahib Hukamnama", "ਸੰਤਹੁ ਰਾਮਦਾਸ ਸਰੋਵਰੁ ਨੀਕਾ ॥", [2]],
      ["Sri Darbar Sahib Hukamnama", "Poh Sangrand · ਸੰਤਹੁ ਰਾਮਦਾਸ ਸਰੋਵਰੁ ਨੀਕਾ ॥", [1, 3]],
    ]);
  });

  it("says the day came out late when SGPC published it late", () => {
    const [plain] = sendMessages("hukamnama", day, [{ id: 1 }], true);
    expect(plain!.body).toBe("Out late today · ਸੰਤਹੁ ਰਾਮਦਾਸ ਸਰੋਵਰੁ ਨੀਕਾ ॥");
    const sangrand = sendMessages(
      "hukamnama",
      { ...day, date: "2026-12-16" },
      [{ id: 1, calendarDays: true }],
      true,
    );
    expect(sangrand[0]!.body).toBe("Poh Sangrand · Out late today · ਸੰਤਹੁ ਰਾਮਦਾਸ ਸਰੋਵਰੁ ਨੀਕਾ ॥");
  });
});
