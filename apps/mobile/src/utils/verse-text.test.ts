import { describe, expect, it } from "vite-plus/test";

import { verseRuns } from "./verse-text.ts";

const verse = {
  gurmukhi: "ਅਪਣਾ ਪ੍ਰਭੂ ਧਿਆਏ ॥੨॥",
  visraam: [{ word: 1, kind: "main" as const }],
};

/** Shows the invisible glue so the expectations can be read. */
const visible = (s: string) =>
  s
    .replaceAll(String.fromCharCode(0x200b), "|")
    .replaceAll(String.fromCharCode(0x2060), "+")
    .replaceAll(String.fromCharCode(0xa0), "~");

describe("verseRuns", () => {
  it("keeps the words apart and the end mark whole", () => {
    const runs = verseRuns(verse, { larivaar: false });
    expect(runs.map((r) => visible(r.text))).toEqual(["ਅਪਣਾ ", "ਪ੍ਰਭੂ ", "ਧਿਆਏ~", "॥+੨+॥"]);
    expect(runs[1]!.visraam).toBe("main");
  });

  it("lets the end mark start a row on a justified page", () => {
    const runs = verseRuns(verse, { larivaar: false, justified: true });
    expect(visible(runs[2]!.text)).toBe("ਧਿਆਏ ");
  });

  it("joins Larivaar with zero-width spaces, still breakable between akhars", () => {
    const runs = verseRuns(verse, { larivaar: true });
    expect(runs.map((r) => visible(r.text))).toEqual(["ਅ|ਪ|ਣਾ|", "ਪ੍ਰ|ਭੂ|", "ਧਿ|ਆ|ਏ~", "॥+੨+॥"]);
  });
});
