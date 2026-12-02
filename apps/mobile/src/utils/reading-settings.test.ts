import { describe, expect, it } from "vite-plus/test";

import { DEFAULT_READING, parseReadingSettings, TEXT_SIZE } from "./reading-settings.ts";

describe("parseReadingSettings", () => {
  it("starts from the defaults", () => {
    expect(parseReadingSettings(undefined)).toEqual(DEFAULT_READING);
    expect(parseReadingSettings("not json")).toEqual(DEFAULT_READING);
  });

  it("keeps what was saved, field by field", () => {
    const saved = parseReadingSettings(
      JSON.stringify({ larivaar: true, englishTranslation: "yes", textSize: 99, extra: 1 }),
    );
    expect(saved.larivaar).toBe(true);
    expect(saved.englishTranslation).toBe(DEFAULT_READING.englishTranslation);
    expect(saved.textSize).toBe(TEXT_SIZE.max);
    expect(saved).not.toHaveProperty("extra");
  });
});
