import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import {
  type AngLine,
  isSgpcText,
  matchSgpc,
  parseSgpcHukamnama,
  type SgpcHukamnama,
  sgpcHukamnamaRequest,
} from "./index.ts";

// Real days, recorded by scripts/make-sgpc-fixture.ts.
const days = JSON.parse(
  readFileSync(new URL("../fixtures/sgpc-days.json", import.meta.url), "utf8"),
) as Record<string, { sgpc: unknown; lines: AngLine[] }>;
const sgpc = (date: string) => parseSgpcHukamnama(days[date]!.sgpc)!;
const match = (date: string) => matchSgpc(sgpc(date), days[date]!.lines);

describe("parseSgpcHukamnama", () => {
  it("reads the date, Ang and text", () => {
    expect(sgpc("2026-12-08")).toMatchObject({ date: "2026-12-08", ang: 632 });
    expect(sgpc("2026-12-08").text).toMatch(/^ਮਨ ਰੇ ਪ੍ਰਭ ਕੀ ਸਰਨਿ ਬਿਚਾਰੋ/);
  });

  it("has nothing for a date not out yet", () => {
    // SGPC's answer for 9 Dec, asked on the morning of 8 Dec 2026.
    const notYet = {
      supported: false,
      hukamnama: { date: "2026-12-09", message: "No Hukamnama Available for this date." },
      pdfFiles: [],
    };
    expect(parseSgpcHukamnama(notYet)).toBeNull();
    expect(
      parseSgpcHukamnama({
        supported: true,
        hukamnama: { date: "2026-12-09", ang: "632", ghukamnama: "" },
      }),
    ).toBeNull();
    expect(parseSgpcHukamnama(null)).toBeNull();
  });

  it("asks the way SGPC's page does", () => {
    const init = sgpcHukamnamaRequest("2026-12-08");
    expect(init.method).toBe("POST");
    expect(init.body).toBe("selected_date=2026-12-08");
    expect(init.headers).toMatchObject({ "x-requested-with": "XMLHttpRequest" });
  });
});

describe("matchSgpc", () => {
  it("finds a day BaniDB doesn't have yet", () => {
    expect(match("2026-12-08")).toEqual([2397]);
    expect(match("2026-12-01")).toEqual([2356]);
  });

  it("takes every shabad of a Vaar's saloks and pauri, including one BaniDB left out", () => {
    // BaniDB's 7 Dec 2026 was 2264 and 2265, the saloks; SGPC's text ends with pauri 21.
    expect(match("2026-12-07")).toEqual([2264, 2265, 2266]);
  });

  it("follows a Hukamnama onto the next Ang", () => {
    expect(match("2026-11-24")).toEqual([2672, 2673, 2674, 2675, 2676, 2677, 2678, 2679]);
    expect(match("2026-11-04")).toEqual([3158]);
  });

  it("allows the letter or two SGPC spells differently", () => {
    expect(match("2026-11-10")).toEqual([2583]); // ਨਾਨਕੁ for ਨਾਨਕ
    expect(match("2026-11-15")).toEqual([2408]); // ੍ਹ for ੑ
    expect(match("2026-11-29")).toEqual([2303]); // ਸੰਙਆ for ਸੰਙਿਆ
    expect(match("2026-12-06")).toEqual([2766]); // ਐਸੇ for ਐਸੈ
  });

  it("takes a stretch of a long bani, from a pauri's end to a pauri's end", () => {
    // 7 Nov 2026 began at pauri 69 of Sidh Gosht, in the middle of BaniDB's 3440, and ran
    // through 3441 and 3442 to the end.
    expect(match("2026-11-07")).toEqual({ shabads: [3440, 3441, 3442], from: 40367, to: 40396 });
    // Pauris 38 to 42 of Oankar, all one shabad of 399 lines in BaniDB.
    expect(match("2013-11-15")).toEqual({ shabads: [3406], from: 39863, to: 39903 });
    // Pauris 16 to 20 of Anand Sahib, likewise one shabad.
    expect(match("2023-09-28")).toEqual({ shabads: [3375], from: 39209, to: 39233 });
  });

  it("gives up on text it can't find, or on lines that aren't there", () => {
    const other: SgpcHukamnama = { ...sgpc("2026-12-08"), text: sgpc("2026-12-07").text };
    expect(matchSgpc(other, days["2026-12-08"]!.lines)).toBeNull();
    expect(matchSgpc(sgpc("2026-12-08"), [])).toBeNull();
  });

  it("prefers the closer of two overlapping readings, a short line apart", () => {
    // A long shabad ending on a short numbered line: the stretch that stops a line earlier
    // is within a long text's tolerance too, but it is the same reading, not another.
    const body = days["2013-11-15"]!.lines.filter(
      (l) => l.verseId >= 39863 && l.verseId <= 39903,
    ).map((l) => ({ ...l, shabadId: 100 }));
    const last = { shabadId: 100, verseId: 39904, gurmukhi: "ਸਚੁ ਨਾਮੁ ॥੪੩॥" };
    const lines = [
      { shabadId: 99, verseId: 1, gurmukhi: "ਸਬਦੁ ॥੧॥" },
      { shabadId: 100, verseId: 2, gurmukhi: "ਰਾਮਕਲੀ ਮਹਲਾ ੧ ॥" },
      ...body,
      last,
      { shabadId: 101, verseId: 39905, gurmukhi: "ਸਬਦੁ ॥੧॥" },
    ];
    const text = [...body, last].map((l) => l.gurmukhi).join(" ");
    expect(matchSgpc({ ...sgpc("2013-11-15"), text }, lines)).toEqual([100]);
  });

  it("gives up when two sets of shabads are both close", () => {
    const lines = days["2026-12-08"]!.lines;
    const shabad = lines.filter((l) => l.shabadId === 2397);
    // The same shabad twice under different ids, as if BaniDB held a duplicate.
    const copy = shabad.map((l) => ({ ...l, shabadId: 9999, verseId: l.verseId + 100_000 }));
    const before = lines.filter((l) => l.shabadId < 2397);
    const after = lines.filter((l) => l.shabadId > 2397);
    expect(matchSgpc(sgpc("2026-12-08"), [...before, ...shabad, ...copy, ...after])).toBeNull();
  });
});

describe("isSgpcText", () => {
  it("knows a day already built from SGPC's shabads, heading and all", () => {
    const lines = days["2026-12-07"]!.lines.filter((l) => [2264, 2265, 2266].includes(l.shabadId));
    expect(isSgpcText(sgpc("2026-12-07"), lines)).toBe(true);
    // BaniDB's 7 Dec, without the pauri.
    expect(
      isSgpcText(
        sgpc("2026-12-07"),
        lines.filter((l) => l.shabadId !== 2266),
      ),
    ).toBe(false);
  });
});
