/**
 * BaniDB's Hukamnama response → our Day. Pure, so the poll cron, the
 * backfill script and the tests all map the same way.
 *
 * Only the fields we use are typed; BaniDB returns much more.
 */
import fixes from "./banidb-fixes.json" with { type: "json" };
import { Day, type Translation, type Verse, type Visraam } from "./day.ts";

type Text = { gurmukhi?: string | null; unicode?: string | null } | null | undefined;

export interface BaniDbVerse {
  verseId: number;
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
 * Days BaniDB has another day's Hukamnama for, or none, and the shabads they should have:
 * most of January to July 2019 (each date has the day before's), 22 November to 13 December
 * 2019 (each has the day after's), ten in 2004 to 2006 its API answers with an error, about
 * 150 more it has none for (most in 2003 and September 2022), and some others. Found by SGPC's
 * own text for each day (hs.sgpc.net/archiveView.php). SGPC's text is itself wrong on some days
 * (23 Mar 2019, 13 May 2023), so from 2015 on, where SGPC has a recording, a day is here only if
 * the recording aligns to SGPC's shabad and not to BaniDB's (6 Dec 2026). Before that, where
 * BaniDB has a shabad and SGPC's text differs, nothing can settle it and BaniDB's is kept.
 * Temporary: once BaniDB corrects its dates (#40), delete the JSON file, this, `hukamnamaFrom`
 * and `hasWrongShabad`.
 */
const FIXES: Record<string, number[] | undefined> = fixes;

/** Shabads by id, in the order given. */
export function banidbShabadsUrl(ids: readonly number[]): string {
  return `https://api.banidb.com/v2/shabads/${ids.join(",")}`;
}

/** Where BaniDB has a past date's Hukamnama, e.g. /v2/hukamnamas/2025/6/15. */
export function banidbUrlFor(date: string): string {
  const shabads = FIXES[date];
  return shabads
    ? banidbShabadsUrl(shabads)
    : `https://api.banidb.com/v2/hukamnamas/${date.split("-").map(Number).join("/")}`;
}

/** A day stored with BaniDB's wrong shabad, before its date was fixed here. */
export function hasWrongShabad(day: Day): boolean {
  const shabads = FIXES[day.date];
  return !!shabads && shabads[0] !== day.shabad.id;
}

/** What `banidbUrlFor(date)` answered, as a Hukamnama: a fixed date is asked for by its shabads. */
export function hukamnamaFrom(date: string, body: unknown): BaniDbHukamnama {
  return FIXES[date] ? shabadsAsHukamnama(date, body) : (body as BaniDbHukamnama);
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
