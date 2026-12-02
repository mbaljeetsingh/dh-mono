import { describe, expect, it } from "vite-plus/test";

import { recordingState } from "./recording.ts";

const url = "https://hs.sgpc.net/uploadhukamnama/hukamnama.mp3";
const lastModified = "2026-12-02T00:23:48+00:00";
const recitation = { url, lastModified, lines: [{ verse: 0, start: 1, end: 2 }] };
const katha = { url, lastModified, chapters: [{ start: 9.9, label: "Shabad read in full" }] };

describe("recordingState", () => {
  it("lights lines when the file is the one the timings were made from", () => {
    // HTTP dates and ISO dates name the same instant.
    expect(recordingState(recitation, "Wed, 02 Dec 2026 00:23:48 GMT", true)).toBe("timed");
  });

  it("treats Katha chapters by the same rule", () => {
    expect(recordingState(katha, "Wed, 02 Dec 2026 00:23:48 GMT", true)).toBe("timed");
  });

  it("refuses a file SGPC has since replaced, even on the same day", () => {
    expect(recordingState(recitation, "Wed, 02 Dec 2026 01:10:00 GMT", true)).toBe("gone");
  });

  it("plays without lighting when there are no timings", () => {
    expect(recordingState({ url, lastModified }, lastModified, true)).toBe("untimed");
  });

  it("falls back to the date when nothing can be compared", () => {
    expect(recordingState({ url }, null, true)).toBe("untimed");
    expect(recordingState({ url }, null, false)).toBe("gone");
    expect(recordingState(recitation, null, false)).toBe("gone");
  });
});
