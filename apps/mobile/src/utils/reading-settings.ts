/**
 * How this person likes the Hukamnama set, remembered on this phone.
 *
 * The first six are the old Hukamnama app's toggles, kept with the same names
 * so people who used it find them where they expect (blueprint screen 16).
 * Visraam marks and text size come after.
 */
export type ReadingSettings = {
  englishTranslation: boolean;
  punjabiTranslation: boolean;
  hindiTransliteration: boolean;
  englishTransliteration: boolean;
  shabadInfo: boolean;
  larivaar: boolean;
  visraam: boolean;
  /** Gurbani size in points; translations scale from it. */
  textSize: number;
};

export const READING_KEY = "dh:reading";

export const TEXT_SIZE = { min: 16, max: 32, step: 2 } as const;

export const DEFAULT_READING: ReadingSettings = {
  englishTranslation: true,
  punjabiTranslation: true,
  hindiTransliteration: false,
  englishTransliteration: false,
  shabadInfo: true,
  larivaar: false,
  visraam: true,
  textSize: 22,
};

/**
 * Stored JSON back into settings. Field by field over the defaults, so a value
 * from an older build, a missing key or a corrupt string never costs the rest.
 */
export function parseReadingSettings(raw: string | undefined | null): ReadingSettings {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object") stored = parsed as Record<string, unknown>;
  } catch {
    // Unreadable: start again from the defaults.
  }
  const out = { ...DEFAULT_READING };
  for (const key of Object.keys(DEFAULT_READING) as (keyof ReadingSettings)[]) {
    const value = stored[key];
    if (key === "textSize") {
      if (typeof value === "number" && Number.isFinite(value)) out.textSize = clampTextSize(value);
    } else if (typeof value === "boolean") {
      out[key] = value;
    }
  }
  return out;
}

/** Every reading choice as it starts: Settings' Reset has nothing to put back. */
export function isDefaultReading(settings: ReadingSettings): boolean {
  return (Object.keys(DEFAULT_READING) as (keyof ReadingSettings)[]).every(
    (key) => settings[key] === DEFAULT_READING[key],
  );
}

export function clampTextSize(size: number): number {
  return Math.min(TEXT_SIZE.max, Math.max(TEXT_SIZE.min, Math.round(size)));
}
