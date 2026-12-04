import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json" with { type: "json" };
import { describe, expect, it } from "vite-plus/test";

import {
  dayKey,
  isSaved,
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
