/**
 * Which shabads are today's Hukamnama, from SGPC, and where they are in BaniDB.
 *
 * SGPC publishes the Hukamnama; BaniDB copies it, sometimes hours later (still 7 Dec's at
 * 9 AM in Amritsar on 8 Dec 2026), sometimes with the wrong shabad (hundreds of days,
 * corrected in December 2026) or part of it (7 Dec 2026 had the two saloks but not the pauri). So
 * SGPC says which Hukamnama it is, and BaniDB, which has it verse by verse with
 * translations, supplies the text: the poll finds SGPC's text among the shabads on its Ang.
 *
 * SGPC's text differs from BaniDB's by a letter here and there (ਚਰਣੀ for ਚਰਣ, ੍ਹ for ੑ, a
 * trailing ਸੁਧੁ), so the match allows a few letters' difference, and only one set of
 * shabads may come that close. Over 1 Nov to 8 Dec 2026 the right set was within 5
 * letters every time and anything else far off. A long bani read a few pauris a day is one
 * long shabad in BaniDB, so SGPC's text is a stretch of it (7 Nov 2026 began at pauri 69 of
 * Sidh Gosht, in the middle of BaniDB's 3440), and the day is that stretch. When nothing
 * matches cleanly the poll asks BaniDB instead.
 */
import type { ShabadPick } from "./banidb.ts";

/** SGPC's Hukamnama for a date, as JSON. Undocumented; the page hs.sgpc.net uses it. */
export const SGPC_HUKAMNAMA_URL = "https://hs.sgpc.net/hssearchhukmanamaTestCalender.php";

/** The request for a date's Hukamnama (POST, as SGPC's page sends it). */
export function sgpcHukamnamaRequest(date: string): RequestInit {
  return {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/x-www-form-urlencoded",
      "x-requested-with": "XMLHttpRequest",
    },
    body: new URLSearchParams({ selected_date: date }).toString(),
  };
}

export interface SgpcHukamnama {
  date: string;
  ang: number;
  /** The Gurbani, without the opening heading (SGPC gives that apart). */
  text: string;
}

/**
 * SGPC's answer, or null when it has none. A date not out yet comes back as
 * `{"supported":false,"hukamnama":{"date":…,"message":"No Hukamnama Available for this date."}}`
 * (checked for the next two days on 8 Dec 2026), so a Hukamnama is never taken from it early.
 */
export function parseSgpcHukamnama(body: unknown): SgpcHukamnama | null {
  const { supported, hukamnama: h } = (body ?? {}) as {
    supported?: unknown;
    hukamnama?: { date?: unknown; ang?: unknown; ghukamnama?: unknown };
  };
  const ang = Number(h?.ang);
  if (supported !== true || !h || typeof h.date !== "string" || typeof h.ghukamnama !== "string")
    return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(h.date) || !Number.isInteger(ang) || ang < 1) return null;
  if (!letters(h.ghukamnama)) return null;
  return { date: h.date, ang, text: h.ghukamnama };
}

/** One Ang of Sri Guru Granth Sahib Ji in BaniDB. */
export function banidbAngUrl(ang: number): string {
  return `https://api.banidb.com/v2/angs/${ang}/G`;
}

export interface AngLine {
  shabadId: number;
  verseId: number;
  gurmukhi: string;
}

/** The lines of a `banidbAngUrl` answer, in order. */
export function angLines(body: unknown): AngLine[] {
  const page = (body as { page?: unknown } | null)?.page;
  if (!Array.isArray(page)) return [];
  return page.flatMap(
    (v: { shabadId?: unknown; verseId?: unknown; verse?: { unicode?: unknown } }) =>
      typeof v.shabadId === "number" &&
      typeof v.verseId === "number" &&
      typeof v.verse?.unicode === "string"
        ? [{ shabadId: v.shabadId, verseId: v.verseId, gurmukhi: v.verse.unicode }]
        : [],
  );
}

/**
 * The shabads SGPC's text is, among the lines of the Angs around its own (the one before,
 * its own and the next, so a shabad that starts earlier or runs on is seen whole), or null
 * if no set matches cleanly. Whole shabads must start within the first lines of a shabad
 * (its heading, which SGPC gives apart) and end on a shabad's last line. A stretch of a long
 * bani (see `ShabadPick`) starts on a shabad's first lines or after a pauri's end, and ends
 * on a pauri's end.
 */
export function matchSgpc(sgpc: SgpcHukamnama, lines: readonly AngLine[]): ShabadPick | null {
  const want = textLetters(sgpc.text);
  const seen = new Set<number>();
  const unique = lines.filter((l) => !seen.has(l.verseId) && seen.add(l.verseId));
  type Candidate = { pick: ShabadPick; d: number; start: number; end: number };
  const best = new Map<string, Candidate>();
  const consider = (pick: ShabadPick, got: string, start: number, end: number) => {
    const key = JSON.stringify(pick);
    const d = distance(stripShudh(got), want, tolerance(want) * 3);
    if (d < (best.get(key)?.d ?? Infinity)) best.set(key, { pick, d, start, end });
  };
  unique.forEach((line, i) => {
    const firstOfShabad = unique.findIndex((l) => l.shabadId === line.shabadId);
    // Lines before the start can only be the shabad's heading. A shabad seen from the first
    // line we have may begin before it, on an Ang we don't have: not its start.
    const atStart = i - firstOfShabad <= MAX_HEADING_LINES && firstOfShabad !== 0;
    const prev = unique[i - 1];
    const afterPauri = prev?.shabadId === line.shabadId && PAURI_END.test(prev.gurmukhi);
    if (!atStart && !afterPauri) return;
    // A stretch from a shabad's start keeps its heading.
    const start = atStart ? firstOfShabad : i;
    const from = unique[start]!.verseId;
    let got = "";
    for (let j = i; j < unique.length; j++) {
      const here = unique[j]!;
      got += letters(here.gurmukhi);
      if (got.length > want.length + LENGTH_SLACK) break;
      if (Math.abs(got.length - want.length) > LENGTH_SLACK) continue;
      // The end of a shabad, known only when the next line is another's: on the last line we
      // have, it may run on, so nothing ends there.
      const next = unique[j + 1];
      if (!next) continue;
      const shabads = [...new Set(unique.slice(i, j + 1).map((l) => l.shabadId))];
      if (atStart && next.shabadId !== here.shabadId) consider(shabads, got, start, j);
      else if (PAURI_END.test(here.gurmukhi))
        consider({ shabads, from, to: here.verseId }, got, start, j);
    }
  });
  const ranked = [...best.values()].sort((a, b) => a.d - b.d);
  const [first, second] = ranked;
  if (!first || first.d > tolerance(want)) return null;
  // Two different places about as close: don't guess. One overlapping the best is the same
  // reading a short line longer or shorter (on a long Hukamnama, where the tolerance is
  // wider), so the closer stands.
  const elsewhere = second && (second.start > first.end || second.end < first.start);
  if (elsewhere && second.d <= tolerance(want)) return null;
  return first.pick;
}

/** A line closing a numbered pauri or verse: `॥੩੯॥`, or the bani's last, `॥੫੪॥੧॥`. */
const PAURI_END = /॥\s*[੦-੯]+\s*॥(\s*[੦-੯]+\s*॥)*\s*$/u;

/**
 * Whether a day's verses are SGPC's text: then a day already stored needs no new lookup.
 * The day's first lines may be headings SGPC gives apart.
 */
export function isSgpcText(sgpc: SgpcHukamnama, verses: readonly { gurmukhi: string }[]): boolean {
  const want = textLetters(sgpc.text);
  for (let skip = 0; skip <= MAX_HEADING_LINES && skip < verses.length; skip++) {
    const got = stripShudh(
      verses
        .slice(skip)
        .map((v) => letters(v.gurmukhi))
        .join(""),
    );
    if (distance(got, want, tolerance(want)) <= tolerance(want)) return true;
  }
  return false;
}

const MAX_HEADING_LINES = 2;
/** How far the lengths may differ before two texts aren't compared at all. */
const LENGTH_SLACK = 40;
/** A few letters, or 1.5% of a long Hukamnama: the most seen for the right shabads was 5 in 946. */
const tolerance = (want: string) => Math.max(6, Math.round(want.length * 0.015));

/**
 * Gurmukhi letters and vowel signs only: no spaces, digits, ॥ or Latin. The two ways of
 * writing a subscript ha (੍ਹ, ੑ) and ya (੍ਯ, ੵ), and bindi and tippi, are made one.
 */
function letters(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\u0A4D\u0A39/g, "\u0A51")
    .replace(/\u0A4D\u0A2F/g, "\u0A75")
    .replace(/\u0A02/g, "\u0A70")
    .replace(/[^\u0A01-\u0A65\u0A70-\u0A75]/g, "");
}

/** ਸੁਧੁ ("checked") closes some Vaars; SGPC and BaniDB don't agree on keeping it. */
const stripShudh = (l: string) => l.replace(/(ਸੁਧੁ|ਸੁਧ)(ਕੀਚੇ)?$/u, "");
const textLetters = (text: string) => stripShudh(letters(text));

/** Levenshtein distance, or anything above `max` once it is sure to exceed it. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  let cur = Array.from({ length: b.length + 1 }, () => 0);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      rowMin = Math.min(rowMin, cur[j]!);
    }
    if (rowMin > max) return max + 1;
    [prev, cur] = [cur, prev];
  }
  return prev[b.length]!;
}
