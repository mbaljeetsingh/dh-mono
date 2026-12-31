/**
 * The daily file: one JSON document per date, the only thing every surface reads.
 *
 * Written to R2 (`days/YYYY-MM-DD.json`; `today.json` points at the current one) only by
 * `apps/web/src/poll-hukamnama.ts`: the morning poll writes today, the archive writes past
 * days, and both fold in timings uploaded later, so a day's file changes after the day is
 * over. The app, the web pages, push notifications and share images read this shape and
 * nothing else; only those two writers (and the app's Random tab) talk to BaniDB.
 *
 * Bump `version` on any breaking change: installed apps keep reading old files
 * from the cache for a long time.
 */
import { z } from "zod";

/** A verse's pause marks, by word index (0-based, split on spaces). */
export const Visraam = z.object({
  word: z.number().int().nonnegative(),
  /** `main` is the longer pause (BaniDB "v"), `secondary` the shorter ("y"). */
  kind: z.enum(["main", "secondary"]),
});

/** One translation, always with where it came from. */
export const Translation = z.object({
  text: z.string(),
  /** BaniDB source key, e.g. `bdb` (BaniDB English), `ss` (Prof. Sahib Singh). */
  source: z.string(),
});

export const Verse = z.object({
  /** BaniDB verse id. */
  id: z.number().int(),
  gurmukhi: z.string(),
  larivaar: z.string(),
  visraam: z.array(Visraam),
  translations: z.object({
    en: Translation.optional(),
    pa: Translation.optional(),
    hi: Translation.optional(),
    es: Translation.optional(),
  }),
  transliterations: z.object({
    en: z.string().optional(),
    hi: z.string().optional(),
    ur: z.string().optional(),
    ipa: z.string().optional(),
  }),
});

/** A stretch of audio where one verse is being read. `verse` indexes `Day.verses`. */
export const LineTiming = z.object({
  verse: z.number().int().nonnegative(),
  start: z.number().nonnegative(),
  end: z.number().nonnegative(),
});

/** A point in the Katha: a quoted verse, or a labelled stretch such as a sakhi. */
export const Chapter = z.object({
  start: z.number().nonnegative(),
  verse: z.number().int().nonnegative().optional(),
  label: z.string().optional(),
});

export const Audio = z.object({
  url: z.url(),
  /**
   * The source file's Last-Modified when timings were made. Each day has its
   * own dated file at SGPC, but SGPC sometimes uploads a day's file again, so a
   * player must check this (or the file's length, when SGPC won't say) before
   * lighting lines: timings for one upload are wrong for the next.
   */
  lastModified: z.iso.datetime({ offset: true }).optional(),
  durationSec: z.number().positive().optional(),
  lines: z.array(LineTiming).optional(),
  chapters: z.array(Chapter).optional(),
});

export const Day = z.object({
  version: z.literal(1),
  /** The Amritsar (IST) calendar date this Hukamnama belongs to. */
  date: z.iso.date(),
  place: z.object({
    id: z.literal("darbar-sahib"),
    name: z.string(),
  }),
  /** When we first saw it published, if we did (not set for backfilled days). */
  publishedAt: z.iso.datetime({ offset: true }).optional(),
  shabad: z.object({
    id: z.number().int(),
    ang: z.number().int().positive(),
    raag: z.object({ gurmukhi: z.string(), english: z.string() }),
    writer: z.object({ gurmukhi: z.string().optional(), english: z.string() }),
    source: z.object({ gurmukhi: z.string(), english: z.string() }),
  }),
  verses: z.array(Verse).min(1),
  audio: z.object({
    recitation: Audio.optional(),
    katha: Audio.optional(),
  }),
});

export type Visraam = z.infer<typeof Visraam>;
export type Translation = z.infer<typeof Translation>;
export type Verse = z.infer<typeof Verse>;
export type LineTiming = z.infer<typeof LineTiming>;
export type Chapter = z.infer<typeof Chapter>;
export type Audio = z.infer<typeof Audio>;
export type Day = z.infer<typeof Day>;

/** Parse untrusted JSON (from the network or disk) into a Day, or throw. */
export function parseDay(json: unknown): Day {
  return Day.parse(json);
}
