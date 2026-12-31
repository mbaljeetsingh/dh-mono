import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import {
  banidbUrlFor,
  dayFromBaniDb,
  hasWrongText,
  firstStartOf,
  parsePick,
  picked,
  larivaarClusters,
  lengthMatches,
  parseDay,
  recordingFor,
  sgpcAudioUrl,
  shabadsAsHukamnama,
  timingsMatch,
  toGurmukhiDigits,
  verseAt,
  wordsWithVisraam,
  wrappableLarivaar,
  type BaniDbHukamnama,
} from "./index.ts";

const read = (name: string) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));
const banidb = read("banidb-2026-12-01.json") as BaniDbHukamnama;
const fixture = parseDay(read("day-2026-12-01.json"));

describe("banidbUrlFor", () => {
  it("asks for a day's stretch of a long bani by its shabads", () => {
    expect(banidbUrlFor("2025-06-15")).toBe("https://api.banidb.com/v2/hukamnamas/2025/6/15");
    // Wrong in BaniDB until December 2026.
    expect(banidbUrlFor("2019-03-12")).toBe("https://api.banidb.com/v2/hukamnamas/2019/3/12");
    // Pauris 38 to 42 of Oankar: BaniDB's date has all 54.
    expect(banidbUrlFor("2013-11-15")).toBe("https://api.banidb.com/v2/shabads/3406");
  });

  it("knows a day stored with the whole bani for its stretch", () => {
    const day = dayFromBaniDb(banidb);
    const stretch = (from: number, to: number) => ({
      ...day,
      date: "2013-11-15",
      verses: [
        { ...day.verses[0]!, id: from },
        { ...day.verses[1]!, id: to },
      ],
    });
    expect(hasWrongText(stretch(39863, 39903))).toBe(false);
    expect(hasWrongText(stretch(39593, 39991))).toBe(true);
  });

  it("knows a day stored before BaniDB corrected it", () => {
    const day = dayFromBaniDb(banidb);
    const [first, last] = [day.verses[0]!, day.verses.at(-1)!];
    const stored = (from: number, to: number, date = "2025-02-16") =>
      hasWrongText({
        ...day,
        date,
        verses: [
          { ...first, id: from },
          { ...last, id: to },
        ],
      });
    const [from, to] = [25890, 25906];
    expect(stored(from, to)).toBe(false);
    // Without the closing pauri, or without the shabads before it.
    expect(stored(from, to - 6)).toBe(true);
    expect(stored(from + 6, to)).toBe(true);
    expect(stored(1, 2, "2025-06-15")).toBe(false);
  });

  it("reads one shabad or several as that date's Hukamnama", () => {
    const shabad = banidb.shabads[0]!;
    expect(dayFromBaniDb(shabadsAsHukamnama("2019-03-12", shabad)).date).toBe("2019-03-12");
    const two = dayFromBaniDb(shabadsAsHukamnama("2019-03-23", { shabads: [shabad, shabad] }));
    expect(two.verses).toHaveLength(shabad.verses.length * 2);
  });
});

describe("picked", () => {
  const verses = banidb.shabads[0]!.verses;
  const stretch = { shabads: [2356], from: verses[6]!.verseId, to: verses[11]!.verseId };

  it("keeps a stretch's verses, on the Ang it starts", () => {
    const shabads = [
      {
        ...banidb.shabads[0]!,
        verses: verses.map((v, i) => ({ ...v, pageNo: 623 + (i > 5 ? 1 : 0) })),
      },
    ];
    const day = dayFromBaniDb(picked({ ...banidb, shabads }, stretch));
    expect(day.verses.map((v) => v.id)).toEqual(verses.slice(6, 12).map((v) => v.verseId));
    expect(day.shabad).toMatchObject({ id: 2356, ang: 624 });
    expect(picked(banidb, [2356])).toBe(banidb);
  });

  it("fails rather than give the whole shabad for a stretch it lacks", () => {
    expect(() => picked(banidb, { ...stretch, from: 1 })).toThrow(/no verses/);
  });

  it("reads a stored pick", () => {
    expect(parsePick([2356])).toEqual([2356]);
    expect(parsePick(stretch)).toEqual(stretch);
    expect(parsePick({ shabads: [], from: 1, to: 2 })).toBeNull();
    expect(parsePick("2356")).toBeNull();
  });
});

describe("dayFromBaniDb", () => {
  const day = dayFromBaniDb(banidb);

  it("maps the shabad details", () => {
    expect(day.date).toBe("2026-12-01");
    expect(day.shabad).toMatchObject({ id: 2356, ang: 623, raag: { english: "Raag Sorath" } });
    expect(day.shabad.writer.english).toBe("Guru Arjan Dev Ji");
    expect(day.verses).toHaveLength(18);
  });

  it("keeps each translation's source, Sahib Singh first for Punjabi", () => {
    const rahao = day.verses[5]!;
    expect(rahao.gurmukhi).toBe("ਸੰਤਹੁ ਰਾਮਦਾਸ ਸਰੋਵਰੁ ਨੀਕਾ ॥");
    expect(rahao.translations.en).toEqual({
      text: "O Saints, the purifying pool of Ram Das is sublime.",
      source: "bdb",
    });
    expect(rahao.translations.pa?.source).toBe("ss");
  });

  it("maps visraam marks to word positions", () => {
    expect(day.verses[4]!.visraam).toEqual([{ word: 2, kind: "main" }]);
    expect(day.verses[0]!.visraam).toEqual([{ word: 0, kind: "secondary" }]);
  });

  it("rejects a response with no shabads", () => {
    expect(() => dayFromBaniDb({ ...banidb, shabads: [] })).toThrow();
  });
});

describe("read-along", () => {
  const lines = fixture.audio.recitation!.lines!;

  it("finds the verse being read", () => {
    expect(verseAt(lines, 130)).toBe(5); // the Rahao line, read from 2:04
    expect(verseAt(lines, 285)).toBe(16);
  });

  it("returns null between timed stretches and outside the recording", () => {
    expect(verseAt(lines, 0)).toBeNull();
    expect(verseAt(lines, 10_000)).toBeNull();
  });

  it("follows repeats by time, not by order", () => {
    // The reader goes back over verses 1–4 after reading them once.
    expect(verseAt(lines, 40)).toBe(1);
    expect(verseAt(lines, 85)).toBe(1);
  });

  it("finds where a verse is first read", () => {
    expect(firstStartOf(lines, 5)).toBe(124);
    expect(firstStartOf(lines, 99)).toBeNull();
  });

  it("only trusts timings made from the file at the URL now", () => {
    const audio = fixture.audio.recitation!;
    expect(timingsMatch(audio, "Tue, 01 Dec 2026 00:33:57 GMT")).toBe(true);
    expect(timingsMatch(audio, "Wed, 02 Dec 2026 00:40:12 GMT")).toBe(false);
    expect(timingsMatch(audio, null)).toBe(false);
  });

  it("knows the file the timings were made from by its length, to a second", () => {
    for (const audio of [fixture.audio.recitation!, fixture.audio.katha!]) {
      const seconds = audio.durationSec!;
      expect(lengthMatches(audio, seconds)).toBe(true);
      expect(lengthMatches(audio, seconds + 0.9)).toBe(true);
      expect(lengthMatches(audio, seconds - 0.9)).toBe(true);
      expect(lengthMatches(audio, seconds + 1.1)).toBe(false);
      expect(lengthMatches(audio, seconds - 1.1)).toBe(false);
      expect(lengthMatches(audio, Number.NaN)).toBe(false);
      // Nothing to light, or nothing to compare with.
      expect(lengthMatches({ ...audio, lines: [], chapters: [] }, seconds)).toBe(false);
      expect(lengthMatches({ ...audio, durationSec: undefined }, seconds)).toBe(false);
    }
  });
});

describe("gurmukhi", () => {
  it("writes Gurmukhi numerals", () => {
    expect(toGurmukhiDigits(623)).toBe("੬੨੩");
  });

  it("marks words with their visraam", () => {
    const words = wordsWithVisraam(fixture.verses[4]!);
    expect(words[2]).toEqual({ text: "ਹਰਿ", visraam: "main" });
    expect(words[0]).toEqual({ text: "ਜਪਿ" });
  });

  it("splits Larivaar into whole akhars, keeping half letters joined", () => {
    expect(larivaarClusters("ਪ੍ਰਭੂ")).toEqual(["ਪ੍ਰ", "ਭੂ"]);
    expect(larivaarClusters("ਸੰਤਹੁ")).toEqual(["ਸੰ", "ਤ", "ਹੁ"]);
    expect(wrappableLarivaar("ਸੰਤਹੁ").split("​").join("")).toBe("ਸੰਤਹੁ");
  });
});

describe("sgpc", () => {
  it("builds the dated archive URLs", () => {
    expect(sgpcAudioUrl("2026-12-01", "recitation")).toBe(
      "https://hs.sgpc.net/hukamnamaaudio/SGPCNET011226.mp3",
    );
    expect(sgpcAudioUrl("2015-06-15", "katha")).toBe(
      "https://hs.sgpc.net/kathaaudio/katha150615.mp3",
    );
    expect(() => sgpcAudioUrl("1/12/26", "katha")).toThrow();
  });

  it("gives every day a recording, keeping stored timings", () => {
    expect(recordingFor({ date: "2024-01-01", audio: {} }, "katha")).toEqual({
      url: "https://hs.sgpc.net/kathaaudio/katha010124.mp3",
    });
    expect(recordingFor(fixture, "recitation")).toBe(fixture.audio.recitation);
  });

  it("matches Katha chapters as well as recitation lines", () => {
    const katha = fixture.audio.katha!;
    expect(timingsMatch(katha, katha.lastModified)).toBe(true);
    expect(timingsMatch({ ...katha, chapters: [] }, katha.lastModified)).toBe(false);
  });
});
