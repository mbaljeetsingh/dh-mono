import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json";
import { describe, expect, it } from "vite-plus/test";

import {
  type AlertDevice,
  alertInWindow,
  alertText,
  dueAtPublish,
  dueInWindow,
  calendarTitle,
  rahaoLine,
  sendMessages,
  windowStart,
} from "./alerts.ts";

const day = parseDay(fixture);
const at = (alertTime: string, timeZone: string, id = 1): AlertDevice => ({
  id,
  timeZone,
  alertMode: "at_time",
  alertTime,
});
const utc = (iso: string) => new Date(iso);

describe("alertInWindow", () => {
  it("matches the window's first minute and not its end", () => {
    const start = utc("2026-12-02T01:30:00Z"); // 07:00 in Amritsar
    expect(alertInWindow(at("07:00", "Asia/Kolkata"), start)).toEqual(start);
    expect(alertInWindow(at("07:14", "Asia/Kolkata"), start)).toEqual(utc("2026-12-02T01:44:00Z"));
    expect(alertInWindow(at("07:15", "Asia/Kolkata"), start)).toBeNull();
    expect(alertInWindow(at("06:59", "Asia/Kolkata"), start)).toBeNull();
  });

  it("uses each zone's own offset, including a +5:45 one", () => {
    const start = utc("2026-12-02T00:15:00Z"); // 06:00 in Kathmandu, 05:45 in Amritsar
    expect(alertInWindow(at("06:00", "Asia/Kathmandu"), start)).not.toBeNull();
    expect(alertInWindow(at("06:00", "Asia/Kolkata"), start)).toBeNull();
    expect(alertInWindow(at("05:45", "Asia/Kolkata"), start)).not.toBeNull();
  });

  it("wraps past local midnight", () => {
    // 23:45 in New York (UTC-5) on 1 Dec.
    const start = utc("2026-12-02T04:45:00Z");
    expect(alertInWindow(at("23:50", "America/New_York"), start)).not.toBeNull();
    expect(alertInWindow(at("00:00", "America/New_York"), start)).toBeNull();
  });

  it("still sends an alert set inside the hour clocks skip in spring", () => {
    // 8 Mar 2026, New York: 02:00 EST becomes 03:00 EDT. 06:45Z is 01:45 EST.
    const start = utc("2026-03-08T06:45:00Z");
    expect(alertInWindow(at("02:30", "America/New_York"), start)).not.toBeNull();
    // The next window starts at 03:00 EDT and takes 03:00, not 02:30 again.
    const next = utc("2026-03-08T07:00:00Z");
    expect(alertInWindow(at("02:30", "America/New_York"), next)).toBeNull();
    expect(alertInWindow(at("03:00", "America/New_York"), next)).not.toBeNull();
  });

  it("keeps a 15-minute window when clocks go back in autumn", () => {
    // 1 Nov 2026, New York: 01:45 EDT (05:45Z), then 01:00 EST at 06:00Z.
    const start = utc("2026-11-01T05:45:00Z");
    expect(alertInWindow(at("01:50", "America/New_York"), start)).not.toBeNull();
    expect(alertInWindow(at("01:15", "America/New_York"), start)).toBeNull();
    // The repeated hour: 01:00 EST matches again, and the consumer's dedupe absorbs it.
    expect(
      alertInWindow(at("01:05", "America/New_York"), utc("2026-11-01T06:00:00Z")),
    ).not.toBeNull();
  });

  it("ignores devices told on publication, and bad times", () => {
    const start = utc("2026-12-02T01:30:00Z");
    expect(
      alertInWindow(
        { id: 1, timeZone: "Asia/Kolkata", alertMode: "published", alertTime: "07:00" },
        start,
      ),
    ).toBeNull();
    expect(alertInWindow(at("7:00", "Asia/Kolkata"), start)).toBeNull();
  });
});

describe("windowStart", () => {
  it("floors a late fire to the window it was scheduled for", () => {
    const scheduled = Date.parse("2026-12-02T01:30:00Z");
    expect(windowStart(scheduled + 4 * 60_000 + 59_000)).toEqual(new Date(scheduled));
  });
});

describe("dueInWindow", () => {
  const published = { date: "2026-12-02", publishedAt: "2026-12-01T23:00:00Z" }; // 04:30 IST
  const devices = [at("07:00", "Asia/Kolkata", 1), at("07:00", "Europe/London", 2)];

  it("takes devices whose time is in this window and after publication", () => {
    const fired = Date.parse("2026-12-02T01:30:40Z"); // 07:00 IST, cron 40 s late
    expect(dueInWindow(devices, published, fired).map((d) => d.id)).toEqual([1]);
  });

  it("leaves a time that came before publication to the publish sweep", () => {
    // 04:00 IST, half an hour before it was out.
    expect(
      dueInWindow([at("04:00", "Asia/Kolkata")], published, Date.parse("2026-12-01T22:30:00Z")),
    ).toEqual([]);
  });

  it("sends nothing for an unpublished or day-old Hukamnama", () => {
    const fired = Date.parse("2026-12-02T01:30:00Z");
    expect(dueInWindow(devices, { date: "2026-12-02" }, fired)).toEqual([]);
    // Next morning's 07:00 London, when BaniDB never moved on.
    expect(dueInWindow(devices, published, Date.parse("2026-12-03T07:00:00Z"))).toEqual([]);
  });

  it("never sends yesterday's shabad as today's in the window the next one comes out in", () => {
    // Out at 04:31 IST yesterday. Today's 04:30 IST window runs before today's is out; a
    // 04:40 alert must wait for it (dueAtPublish) rather than get yesterday's.
    const yesterday = { date: "2026-12-02", publishedAt: "2026-12-01T23:01:00Z" };
    const fired = Date.parse("2026-12-02T23:00:00Z");
    expect(dueInWindow([at("04:40", "Asia/Kolkata")], yesterday, fired)).toEqual([]);
  });

  it("holds an alert whose time comes when the newest day is yesterday's in Amritsar and on the phone", () => {
    // 7 Dec, out at 05:48 IST. Each device's time, the night before 8 Dec is out.
    const dec7 = { date: "2026-12-07", publishedAt: "2026-12-07T00:18:00Z" };
    const due = (alertTime: string, zone: string, when: string) =>
      dueInWindow([at(alertTime, zone)], dec7, Date.parse(when)).length === 1;
    // 01:00 on 8 Dec in Amritsar: 7 Dec is yesterday's there. Held for 8 Dec.
    expect(due("01:00", "Asia/Kolkata", "2026-12-07T19:30:00Z")).toBe(false);
    // 05:30 on 8 Dec in Sydney, 00:00 in Amritsar: yesterday's in both. Held.
    expect(due("05:30", "Australia/Sydney", "2026-12-07T18:30:00Z")).toBe(false);
    // 20:00 on 7 Dec in London, 01:30 on 8 Dec in Amritsar: still 7 Dec on the phone. Sent.
    expect(due("20:00", "Europe/London", "2026-12-07T20:00:00Z")).toBe(true);
    // 05:00 on 8 Dec in Auckland, 21:30 on 7 Dec in Amritsar: 7 Dec is still Amritsar's. Sent.
    expect(due("05:00", "Pacific/Auckland", "2026-12-07T16:00:00Z")).toBe(true);
  });
});

describe("dueAtPublish", () => {
  const published = { date: "2026-12-02", publishedAt: "2026-12-01T23:00:00Z" }; // 04:30 IST, 18:00 New York
  it("takes every published device and at-time devices whose time just passed", () => {
    const devices: AlertDevice[] = [
      { id: 1, timeZone: "America/New_York", alertMode: "published", alertTime: null },
      at("04:00", "Asia/Kolkata", 2), // 30 min ago, held for it: told now
      at("04:30", "Asia/Kolkata", 3), // this minute: told now
      at("07:00", "Asia/Kolkata", 4), // later today: the window cron
      at("07:00", "America/New_York", 5), // 11 hours ago: waits for tomorrow 07:00
      at("15:00", "America/New_York", 6), // 3 hours ago: just inside the grace
      at("14:59", "America/New_York", 7), // just outside it
    ];
    expect(dueAtPublish(devices, published).map((d) => d.id)).toEqual([1, 2, 3, 6]);
  });

  it("takes at-time devices still to come in the window it was published in", () => {
    // Out at 04:31 IST: the 04:30 window's cron has already run without it.
    const late = { date: "2026-12-02", publishedAt: "2026-12-01T23:01:00Z" };
    const devices = [
      at("04:40", "Asia/Kolkata", 1), // later in this window: told now
      at("04:44", "Asia/Kolkata", 2), // its last minute: told now
      at("04:45", "Asia/Kolkata", 3), // the next window's cron
    ];
    expect(dueAtPublish(devices, late).map((d) => d.id)).toEqual([1, 2]);
  });

  it("on a late morning, tells every device whose time was held for it", () => {
    // 8 Dec 2026, out at 09:40 IST.
    const dec8 = { date: "2026-12-08", publishedAt: "2026-12-08T04:10:00Z" };
    const devices = [
      at("01:00", "Asia/Kolkata", 1), // held at 01:00 IST
      at("05:30", "Asia/Kolkata", 2), // held at 05:30 IST
      at("00:10", "Europe/London", 3), // 05:40 IST on 8 Dec, 8 Dec in London too: held
      at("05:30", "Australia/Sydney", 4), // 00:00 IST on 8 Dec: held
      at("20:00", "Europe/London", 5), // 7 Dec in London: had 7 Dec, waits for its time
      at("05:00", "Australia/Sydney", 6), // 23:30 IST on 7 Dec: had 7 Dec
      at("19:00", "America/Toronto", 7), // 05:30 IST, but 7 Dec in Toronto: had 7 Dec
    ];
    expect(dueAtPublish(devices, dec8).map((d) => d.id)).toEqual([1, 2, 3, 4]);
  });

  it("tells a device now when the clocks going back would hold its next time past this day", () => {
    // 4 Apr 2026, out at 03:00 IST, 08:30 on Lord Howe. Its 05:29 came at 23:59 IST on 3 Apr
    // (3 Apr's); Lord Howe's clocks go back half an hour that night, so its next 05:29 is 00:29
    // IST on 5 Apr, when 4 Apr is yesterday's in both places.
    const apr4 = { date: "2026-04-04", publishedAt: "2026-04-03T21:30:00Z" };
    expect(dueAtPublish([at("05:29", "Australia/Lord_Howe")], apr4)).toHaveLength(1);
    // Its next 04:00 is 23:00 IST on 4 Apr: told 4 Apr then.
    expect(dueAtPublish([at("04:00", "Australia/Lord_Howe")], apr4)).toHaveLength(0);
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

  it("says the day came out late in the publish sweep's alert, after the day's name", () => {
    expect(sendMessages("hukamnama", day, [{ id: 1 }], true)[0]?.body).toBe(
      "Out late today · ਸੰਤਹੁ ਰਾਮਦਾਸ ਸਰੋਵਰੁ ਨੀਕਾ ॥",
    );
    expect(alertText("hukamnama", { ...day, date: "2026-12-16" }, true, true).body).toBe(
      "Poh Sangrand · Out late today · ਸੰਤਹੁ ਰਾਮਦਾਸ ਸਰੋਵਰੁ ਨੀਕਾ ॥",
    );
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
});
