import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json" with { type: "json" };
import { describe, expect, it } from "vite-plus/test";

import type { Track } from "./player-store.ts";
import { arrived, untimedDate, watchKey } from "./timings-watch.ts";

const day = parseDay(fixture);
const { lines: _lines, ...bare } = day.audio.recitation!;
const playing: Track = {
  day: { ...day, audio: { recitation: bare } },
  kind: "recitation",
  audio: bare,
  url: bare.url,
};

describe("untimedDate", () => {
  it("asks for the day of a recording playing without read-along, and only then", () => {
    expect(untimedDate(playing)).toBe(day.date);
    expect(untimedDate({ ...playing, audio: day.audio.recitation! })).toBeNull();
    expect(untimedDate(null)).toBeNull();
  });
});

describe("watchKey", () => {
  it("gives the recitation and the Katha of one day their own watch", () => {
    const katha: Track = { ...playing, kind: "katha", audio: { url: "https://k.test/k.mp3" } };
    expect(watchKey(playing)).not.toBe(watchKey(katha));
    expect(watchKey({ ...playing, audio: day.audio.recitation! })).toBeNull();
  });
});

describe("arrived", () => {
  it("hands over the timings a newer copy of the day brings", () => {
    expect(arrived(playing, day)).toEqual({ ...playing, day, audio: day.audio.recitation });
  });

  it("keeps a downloaded file playing from the phone", () => {
    const local = { ...playing, url: "file:///cache/hukamnama-2026-12-01.mp3" };
    expect(arrived(local, day)?.url).toBe(local.url);
  });

  it("brings nothing for the same copy, another day, or another file", () => {
    expect(arrived(playing, playing.day)).toBeNull();
    expect(arrived(playing, { ...day, date: "2026-12-02" })).toBeNull();
    const elsewhere = { ...day.audio.recitation!, url: "https://example.org/other.mp3" };
    expect(arrived(playing, { ...day, audio: { recitation: elsewhere } })).toBeNull();
    expect(arrived({ ...playing, audio: day.audio.recitation! }, day)).toBeNull();
  });
});
