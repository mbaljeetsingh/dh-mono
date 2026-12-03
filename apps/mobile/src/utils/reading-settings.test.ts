import { describe, expect, it } from "vite-plus/test";

import {
  DEFAULT_READING,
  isDefaultReading,
  parseReadingSettings,
  TEXT_SIZE,
} from "./reading-settings.ts";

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

describe("isDefaultReading", () => {
  it("is true only when every choice is as it starts", () => {
    expect(isDefaultReading({ ...DEFAULT_READING })).toBe(true);
    expect(isDefaultReading({ ...DEFAULT_READING, larivaar: true })).toBe(false);
    expect(isDefaultReading({ ...DEFAULT_READING, textSize: 24 })).toBe(false);
  });
});
