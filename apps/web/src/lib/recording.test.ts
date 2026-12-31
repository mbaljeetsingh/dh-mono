import { sgpcAudioUrl } from "@dh/core";
import { describe, expect, it } from "vite-plus/test";

import { checkedFile, recordingState } from "./recording.ts";

const url = sgpcAudioUrl("2026-12-02", "recitation");
const lastModified = "2026-12-02T00:23:48+00:00";
const recitation = { url, lastModified, lines: [{ verse: 0, start: 1, end: 2 }] };
const katha = { url, lastModified, chapters: [{ start: 9.9, label: "Shabad read in full" }] };

describe("recordingState", () => {
  it("lights lines when the file is the one the timings were made from", () => {
    // HTTP dates and ISO dates name the same instant.
    expect(recordingState(recitation, "Wed, 02 Dec 2026 00:23:48 GMT")).toBe("timed");
  });

  it("treats Katha chapters by the same rule", () => {
    expect(recordingState(katha, "Wed, 02 Dec 2026 00:23:48 GMT")).toBe("timed");
  });

  it("still plays a day's file SGPC uploaded again, without lighting lines", () => {
    expect(recordingState(recitation, "Sat, 05 Dec 2026 09:52:10 GMT")).toBe("untimed");
  });

  it("plays a past day that has no timings yet", () => {
    expect(recordingState({ url }, lastModified)).toBe("untimed");
  });

  it("still plays, its lines left to the player, when SGPC wouldn't say whether the file is there", () => {
    expect(recordingState(recitation, undefined)).toBe("unchecked");
    expect(recordingState({ url }, undefined)).toBe("unchecked");
  });

  it("has nothing to play, unanswered, on days from before SGPC kept recordings", () => {
    expect(checkedFile("2016-01-01", "recitation", undefined)).toBeNull();
    expect(checkedFile("2016-01-02", "recitation", undefined)).toBeUndefined();
    expect(checkedFile("2013-01-04", "katha", undefined)).toBeNull();
    expect(checkedFile("2013-01-05", "katha", undefined)).toBeUndefined();
    // An answer always stands.
    expect(checkedFile("2012-01-01", "katha", lastModified)).toBe(lastModified);
    expect(checkedFile("2020-01-01", "katha", null)).toBeNull();
  });

  it("has nothing to play when SGPC has no file for the day", () => {
    expect(recordingState({ url }, null)).toBe("gone");
    expect(recordingState(recitation, null)).toBe("gone");
  });
});
