/**
 * Read-along timings, from the aligner's upload to the day file.
 *
 * The aligner (tools/aligner, run by align.yml) never touches `days/<date>.json`. It PUTs
 * its output to /api/timings/<date>/<kind>, which stores it as `timings/<date>/<kind>.json`.
 * The poll (today) or the archive (past days), each the only writer of its day files
 * (src/poll-hukamnama.ts), folds it in with `mergeTimings` on its next run. Two writers of one file would lose each other's changes,
 * and timings written straight into a day could land on a day whose recording SGPC has
 * since uploaded again.
 */
import { Audio, AUDIO_KINDS, type AudioKind, type Day, sgpcAudioUrl } from "@dh/core";

export const KINDS = AUDIO_KINDS;
export type Kind = AudioKind;

export const timingsKey = (date: string, kind: Kind) => `timings/${date}/${kind}.json`;
/** What align.yml was last started for, and how often (`requestAlignments`). */
export const requestedKey = (date: string, kind: Kind) => `timings/${date}/${kind}.requested`;
/** align.yml's report that a recording didn't match the day's text (mismatch.ts). */
export const mismatchKey = (date: string, kind: Kind) => `mismatch/${date}/${kind}.json`;
export const isKind = (value: string): value is Kind =>
  (KINDS as readonly string[]).includes(value);

const sameInstant = (a: string | undefined, b: string | undefined) =>
  !!a && !!b && Date.parse(a) === Date.parse(b);

/**
 * Problems with an upload, or none. What the schema cannot say: the file is SGPC's dated
 * file for this date and kind, and the lines are sorted and do not overlap (read-along's `verseAt` is a binary search and silently depends on it).
 * Verse indexes are checked at merge time, against the day itself.
 */
export function timingsProblems(date: string, kind: Kind, raw: unknown): string[] {
  const parsed = Audio.safeParse(raw);
  if (!parsed.success) return parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  const audio = parsed.data;
  const problems: string[] = [];
  if (audio.url !== sgpcAudioUrl(date, kind))
    problems.push(`url is not SGPC's ${kind} file for ${date}`);
  // No check that lastModified falls on `date`: SGPC sometimes uploads a day's file again
  // later (15 Jun 2025's carries 19 Jun). Matching the day's own lastModified at merge
  // time is what ties timings to the file.
  if (!audio.lastModified) problems.push("lastModified is required");
  if (kind === "recitation") {
    const lines = audio.lines ?? [];
    if (!lines.length) problems.push("recitation needs lines");
    lines.forEach((l, i) => {
      if (l.end <= l.start) problems.push(`line ${i} ends before it starts`);
      const next = lines[i + 1];
      if (next && next.start < l.end) problems.push(`line ${i} overlaps the next`);
    });
  } else {
    const chapters = audio.chapters ?? [];
    if (!chapters.length) problems.push("katha needs chapters");
    chapters.forEach((c, i) => {
      if (c.verse === undefined && !c.label)
        problems.push(`chapter ${i} has neither verse nor label`);
      const next = chapters[i + 1];
      if (next && next.start < c.start) problems.push(`chapter ${i} is out of order`);
    });
  }
  return problems;
}

/**
 * An upload: the aligner's Audio, and the day's verse ids it was made from (`textOf`).
 * Uploads from before align.yml sent them have no `text`.
 */
export type Upload = Audio & { text?: string };
export type Timings = Partial<Record<Kind, Upload>>;

/** A day's text, as the aligner and `requestAlignments` name it: its verse ids. */
export const textOf = (day: Pick<Day, "verses">) => day.verses.map((v) => v.id).join(",");

export type MergeOutcome =
  /** Folded into the day (and different from what the day had). */
  | "merged"
  /** Already in the day exactly. */
  | "current"
  /** The day has no recording of this kind yet: keep the upload and try on a later poll. */
  | "waiting"
  /** Made from another file than the day's (SGPC uploaded the day again): never merged. */
  | "stale"
  /**
   * Made from another text than the day's: the text changed while align.yml ran (SGPC's
   * shabads replaced BaniDB's, or BaniDB corrected it). Never merged; the run started for
   * the new text replaces it.
   */
  | "other-text"
  /** Names verses the day does not have. */
  | "invalid";

/**
 * The day with every upload that belongs to its recordings folded in.
 *
 * An upload belongs only when its url and lastModified are exactly the day's audio's. The
 * poll sets those from SGPC's HEAD, so a match means the timings were made from the very
 * file the day points at; anything else is for a file that is no longer there.
 */
export function mergeTimings(
  day: Day,
  timings: Timings,
): { day: Day; outcomes: Partial<Record<Kind, MergeOutcome>> } {
  const outcomes: Partial<Record<Kind, MergeOutcome>> = {};
  const audio = { ...day.audio };
  for (const kind of KINDS) {
    const upload = timings[kind];
    if (!upload) continue;
    const current = audio[kind];
    if (!current?.lastModified) {
      outcomes[kind] = "waiting";
      continue;
    }
    if (current.url !== upload.url || !sameInstant(current.lastModified, upload.lastModified)) {
      outcomes[kind] = "stale";
      continue;
    }
    if (upload.text !== undefined && upload.text !== textOf(day)) {
      outcomes[kind] = "other-text";
      continue;
    }
    const verses = [...(upload.lines ?? []), ...(upload.chapters ?? [])].map((t) => t.verse);
    if (verses.some((v) => v !== undefined && v >= day.verses.length)) {
      outcomes[kind] = "invalid";
      continue;
    }
    const next = {
      url: current.url,
      // The day's own spelling of the same instant, so a re-poll compares equal.
      lastModified: current.lastModified,
      ...(upload.durationSec !== undefined && { durationSec: upload.durationSec }),
      ...(upload.lines && { lines: upload.lines }),
      ...(upload.chapters && { chapters: upload.chapters }),
    };
    outcomes[kind] = JSON.stringify(next) === JSON.stringify(current) ? "current" : "merged";
    audio[kind] = next;
  }
  return { day: { ...day, audio }, outcomes };
}

/** Whether a recording has its read-along data: lines for the recitation, chapters for Katha. */
export function hasTimings(audio: Audio | undefined): boolean {
  return !!(audio?.lines?.length || audio?.chapters?.length);
}
