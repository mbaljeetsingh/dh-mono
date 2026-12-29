/**
 * BaniDB's Hukamnama response → our Day. Pure, so the poll cron, the
 * backfill script and the tests all map the same way.
 *
 * Only the fields we use are typed; BaniDB returns much more.
 */
import corrected from "./banidb-corrected.json" with { type: "json" };
import fixes from "./banidb-fixes.json" with { type: "json" };
import { Day, type Translation, type Verse, type Visraam } from "./day.ts";

type Text = { gurmukhi?: string | null; unicode?: string | null } | null | undefined;

export interface BaniDbVerse {
  verseId: number;
  /** The Ang the verse is on. */
  pageNo?: number;
  verse: { unicode: string };
  larivaar: { unicode: string };
  translation: {
    en?: Record<string, string | null | undefined>;
    pu?: Record<string, Text>;
    hi?: Record<string, string | null | undefined>;
    es?: Record<string, string | null | undefined>;
  };
  transliteration?: { en?: string; hi?: string; ur?: string; ipa?: string };
  visraam?: { sttm?: { p: number | string; t: string }[] };
}

export interface BaniDbHukamnama {
  date: { gregorian: { year: number; month: number; date: number } };
  shabads: {
    shabadInfo: {
      shabadId: number;
      pageNo: number;
      source: { unicode: string; english: string };
      raag: { unicode: string; english: string };
      writer: { unicode: string | null; english: string };
    };
    verses: BaniDbVerse[];
  }[];
}

/** First non-empty string among the given source keys, with the key it came from. */
function pick(
  sources: Record<string, string | null | undefined> | undefined,
  order: string[],
): Translation | undefined {
  for (const key of order) {
    const text = sources?.[key]?.trim();
    if (text) return { text, source: key };
  }
  return undefined;
}

function pickPunjabi(sources: Record<string, Text> | undefined): Translation | undefined {
  // Prof. Sahib Singh first: it is the teeka the shared Hukamnama images use.
  for (const key of ["ss", "ft", "bdb", "ms"]) {
    const text = sources?.[key]?.unicode?.trim();
    if (text) return { text, source: key };
  }
  return undefined;
}

function visraam(v: BaniDbVerse): Visraam[] {
  return (v.visraam?.sttm ?? []).flatMap((m) => {
    const kind = m.t === "v" ? "main" : m.t === "y" ? "secondary" : null;
    const word = Number(m.p);
    return kind && Number.isInteger(word) && word >= 0 ? [{ word, kind }] : [];
  });
}

function verse(v: BaniDbVerse): Verse {
  const tr = v.transliteration ?? {};
  return {
    id: v.verseId,
    gurmukhi: v.verse.unicode,
    larivaar: v.larivaar.unicode,
    visraam: visraam(v),
    translations: {
      en: pick(v.translation.en, ["bdb", "ssk", "ms"]),
      pa: pickPunjabi(v.translation.pu),
      hi: pick(v.translation.hi, ["ss"]),
      es: pick(v.translation.es, ["sn"]),
    },
    transliterations: { en: tr.en, hi: tr.hi, ur: tr.ur, ipa: tr.ipa },
  };
}

/**
 * Days when only a stretch of a long bani was read (`Stretch`): Oankar, Anand Sahib, Sidh Gosht
 * and others. BaniDB's dates hold whole shabads, so for these it has more than was read (all 399
 * lines of Oankar on 13 Jul 2017) or, on three of them, nothing. Each is from SGPC's text for the
 * day (`matchSgpc`). Not a stopgap: they stay for as long as BaniDB's dates hold whole shabads.
 */
const FIXES: Record<string, Stretch | undefined> = fixes;

/**
 * The first and last verse of days BaniDB had only part of (or, on one, too much) until it
 * corrected 782 dates in late December 2026 (#40), and that we had stored by then. A day stored
 * before that is built again when it's next opened (`hasWrongText`), one at a time rather than
 * all from BaniDB at once. Checked against BaniDB's corrected answers on 29 Dec 2026. Once they
 * have all been built again, delete the JSON file and this.
 */
const CORRECTED: Record<string, number[] | undefined> = corrected;

/**
 * Which of BaniDB's text a day is: whole shabads, by id, or a stretch of them. A long bani is
 * one shabad in BaniDB (Oankar, Anand Sahib) or a few long blocks (Sidh Gosht), but is read a
 * few pauris a day: 15 Nov 2013 was pauris 38 to 42 of Oankar's 54, where BaniDB's date gave
 * all 399 lines, and 7 Nov 2026 began at pauri 69 of Sidh Gosht, inside BaniDB's 3440. A
 * stretch is the verses `from` to `to` (BaniDB verse ids, both kept) of those shabads, in order.
 */
export type ShabadPick = number[] | Stretch;
export type Stretch = { shabads: number[]; from: number; to: number };

/** The shabads to ask BaniDB for. */
export const pickedShabads = (pick: ShabadPick): number[] =>
  Array.isArray(pick) ? pick : pick.shabads;

const ids = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length > 0 && v.every(Number.isInteger);

/** A stored pick (`sgpc/<date>`), or null if it isn't one. */
export function parsePick(json: unknown): ShabadPick | null {
  if (ids(json)) return json;
  const p = json as { shabads?: unknown; from?: unknown; to?: unknown } | null;
  return p && ids(p.shabads) && Number.isInteger(p.from) && Number.isInteger(p.to)
    ? { shabads: p.shabads, from: p.from as number, to: p.to as number }
    : null;
}

/**
 * BaniDB's shabads as the pick has them: a stretch keeps only its verses, and its Ang is the
 * one it starts on. Throws when the stretch isn't there, rather than give the whole bani.
 */
export function picked(res: BaniDbHukamnama, pick: ShabadPick): BaniDbHukamnama {
  if (Array.isArray(pick)) return res;
  const all = res.shabads.flatMap((s) => s.verses.map((v) => v.verseId));
  const start = all.indexOf(pick.from);
  const end = all.indexOf(pick.to);
  if (start < 0 || end < start)
    throw new Error(`shabads ${pick.shabads.join(",")} have no verses ${pick.from} to ${pick.to}`);
  const keep = new Set(all.slice(start, end + 1));
  const shabads = res.shabads.flatMap((s) => {
    const verses = s.verses.filter((v) => keep.has(v.verseId));
    return verses.length ? [{ ...s, verses }] : [];
  });
  const first = shabads[0]!;
  const pageNo = first.verses[0]!.pageNo ?? first.shabadInfo.pageNo;
  shabads[0] = { ...first, shabadInfo: { ...first.shabadInfo, pageNo } };
  return { ...res, shabads };
}

/** Shabads by id, in the order given. */
export function banidbShabadsUrl(ids: readonly number[]): string {
  return `https://api.banidb.com/v2/shabads/${ids.join(",")}`;
}

/** Where BaniDB has a past date's Hukamnama, e.g. /v2/hukamnamas/2025/6/15. */
export function banidbUrlFor(date: string): string {
  const pick = FIXES[date];
  return pick
    ? banidbShabadsUrl(pickedShabads(pick))
    : `https://api.banidb.com/v2/hukamnamas/${date.split("-").map(Number).join("/")}`;
}

/** A day stored with the whole bani for its stretch, or from before BaniDB corrected its date. */
export function hasWrongText(day: Day): boolean {
  const stretch = FIXES[day.date];
  const [from, to] = stretch ? [stretch.from, stretch.to] : (CORRECTED[day.date] ?? []);
  if (from === undefined) return false;
  return day.verses[0]?.id !== from || day.verses.at(-1)?.id !== to;
}

/** What `banidbUrlFor(date)` answered, as a Hukamnama: a stretch is asked for by its shabads. */
export function hukamnamaFrom(date: string, body: unknown): BaniDbHukamnama {
  const pick = FIXES[date];
  return pick ? picked(shabadsAsHukamnama(date, body), pick) : (body as BaniDbHukamnama);
}

/** What `banidbShabadsUrl` answered, as that date's Hukamnama. */
export function shabadsAsHukamnama(date: string, body: unknown): BaniDbHukamnama {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  type Shabad = BaniDbHukamnama["shabads"][number];
  const found = body as { shabads?: Shabad[] } & Partial<Shabad>;
  // One shabad comes back on its own, several as a list.
  const shabads = found.shabads ?? (found.verses ? [found as Shabad] : []);
  return { date: { gregorian: { year, month, date: day } }, shabads };
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Map a BaniDB `/v2/hukamnamas/...` response. Today's Hukamnama is one shabad;
 * if BaniDB ever returns several, their verses are joined in order under the
 * first shabad's details.
 */
export function dayFromBaniDb(
  res: BaniDbHukamnama,
  extra: Partial<Pick<Day, "publishedAt" | "audio">> = {},
): Day {
  const first = res.shabads[0];
  if (!first) throw new Error("BaniDB response has no shabads");
  const info = first.shabadInfo;
  const g = res.date.gregorian;
  return Day.parse({
    version: 1,
    date: `${g.year}-${pad(g.month)}-${pad(g.date)}`,
    place: { id: "darbar-sahib", name: "Sri Darbar Sahib, Amritsar" },
    publishedAt: extra.publishedAt,
    shabad: {
      id: info.shabadId,
      ang: info.pageNo,
      raag: { gurmukhi: info.raag.unicode, english: info.raag.english },
      writer: { gurmukhi: info.writer.unicode ?? undefined, english: info.writer.english },
      source: { gurmukhi: info.source.unicode, english: info.source.english },
    },
    verses: res.shabads.flatMap((s) => s.verses.map(verse)),
    audio: extra.audio ?? {},
  });
}
