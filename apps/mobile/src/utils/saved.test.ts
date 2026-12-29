import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json" with { type: "json" };
import { describe, expect, it } from "vite-plus/test";

import {
  dayKey,
  isSaved,
  lineIndex,
  lineKey,
  NOTE_MAX,
  parseSaved,
  setNote,
  toggleDay,
  toggleLine,
} from "./saved.ts";

const day = parseDay(fixture);
const now = new Date("2026-12-01T05:00:00Z");

describe("saving", () => {
  it("saves a day with its leading line, and unsaves it", () => {
    const saved = toggleDay([], day, now);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: "day", date: "2026-12-01", ang: 623 });
    expect(saved[0]!.gurmukhi).toBe(day.verses[5]!.gurmukhi);
    expect(toggleDay(saved, day, now)).toEqual([]);
  });

  it("saves lines newest first, each on its own", () => {
    let saved = toggleLine([], day, 2, now);
    saved = toggleLine(saved, day, 6, now);
    expect(saved.map((s) => s.kind === "line" && s.verse)).toEqual([6, 2]);
    expect(isSaved(saved, lineKey(day, 2))).toBe(true);
    expect(isSaved(toggleLine(saved, day, 2, now), lineKey(day, 2))).toBe(false);
  });

  it("keeps a random shabad apart from the day's Hukamnama, and undated", () => {
    const saved = toggleDay(toggleDay([], day, now), day, now, true);
    expect(saved).toHaveLength(2);
    expect(dayKey(day, true)).not.toBe(dayKey(day));
    expect(saved[0]!.date).toBeUndefined();
  });
});

describe("a day whose text was corrected", () => {
  // As 21 May 2025: BaniDB added a shabad before the one it had.
  const corrected = {
    ...day,
    shabad: { ...day.shabad, id: day.shabad.id - 1 },
    verses: [{ ...day.verses[0]!, id: 1 }, ...day.verses],
  };

  it("is still saved, and so is its line", () => {
    const saved = toggleLine(toggleDay([], day, now), day, 2, now);
    expect(isSaved(saved, dayKey(corrected))).toBe(true);
    expect(isSaved(saved, lineKey(corrected, 3))).toBe(true);
    expect(toggleDay(saved, corrected, now).map((i) => i.kind)).toEqual(["line"]);
  });

  it("opens a saved line where it is now", () => {
    expect(lineIndex(corrected, lineKey(day, 2), 2)).toBe(3);
    expect(lineIndex(day, "line:7", 2)).toBe(2);
    expect(lineIndex(day, undefined, 2)).toBe(2);
  });

  it("is found under the keys older versions stored", () => {
    const [line, whole] = toggleLine(toggleDay([], day, now), day, 2, now);
    const id = day.verses[2]!.id;
    const old = [
      { ...line!, key: `line:2356:${id}` },
      { ...whole!, key: "day:2026-12-01:2356", note: "for Papa ji" },
      { ...whole!, key: "day:random:2356" },
      { ...whole!, key: "day:2026-12-01:2355" },
    ];
    const read = parseSaved(JSON.stringify(old));
    // Two that would share a key are both kept.
    expect(read.map((i) => i.key)).toEqual([
      `line:${id}`,
      "day:2026-12-01",
      "day:random:2356",
      "day:2026-12-01:2355",
    ]);
    expect(read[1]!.note).toBe("for Papa ji");
    // Un-saving takes both, or the one left would show the day as saved again.
    const left = parseSaved(JSON.stringify(toggleDay(read, day, now)));
    expect(left.map((i) => i.key)).toEqual([`line:${id}`, "day:random:2356"]);
  });
});

describe("notes", () => {
  it("sets, trims, caps and clears a note", () => {
    const saved = toggleDay([], day, now);
    const key = saved[0]!.key;
    expect(setNote(saved, key, "  for Papa ji ")[0]!.note).toBe("for Papa ji");
    expect(setNote(saved, key, "x".repeat(500))[0]!.note).toHaveLength(NOTE_MAX);
    expect(setNote(setNote(saved, key, "a"), key, " ")[0]).not.toHaveProperty("note");
  });
});

describe("reading back", () => {
  it("survives anything stored", () => {
    expect(parseSaved(undefined)).toEqual([]);
    expect(parseSaved("{not json")).toEqual([]);
    expect(parseSaved('{"a":1}')).toEqual([]);
    const saved = toggleDay([], day, now);
    expect(parseSaved(JSON.stringify([...saved, { kind: "x" }, null]))).toEqual(saved);
  });
});
