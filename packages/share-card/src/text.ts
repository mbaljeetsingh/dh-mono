/** The words on a card: what is drawn, cleaned so it shapes correctly. */
import { type Day, isHeading, type Verse, toGurmukhiDigits } from "@dh/core";

const NASAL = "ੰਂ";
const VOWEL_SIGNS = "ਾਿੀੁੂੇੈੋੌ";
const misordered = new RegExp(`([${NASAL}])([${VOWEL_SIGNS}])`, "g");

/**
 * Fix sequences no shaper can draw. BaniDB's Sahib Singh teeka has tippi or
 * bindi typed before the vowel sign (ਸਮੰੁਦਰ for ਸਮੁੰਦਰ on 1 Dec 2026), which
 * Chromium and every other HarfBuzz renderer draw as a broken cluster with a
 * dotted circle. Both marks have combining class 0, so Unicode normalisation
 * won't reorder them. Also joins the doubled danda left where verses' teeka
 * are run together, and collapses whitespace.
 */
export function normalizeText(text: string): string {
  return cleanGurmukhi(text).replace(/।\s*।/g, "।");
}

/** Only the mark reordering and whitespace: all Gurbani gets, and a no-op on BaniDB's. */
function cleanGurmukhi(text: string): string {
  return text.replace(misordered, "$2$1").replace(/\s+/g, " ").trim();
}

/** The whole shabad as one paragraph. */
export function shabadText(verses: readonly Verse[]): string {
  return cleanGurmukhi(verses.map((v) => v.gurmukhi).join(" "));
}

/** The languages a shabad is explained in. */
export type Meaning = "pa" | "hi" | "en";

/** Who a translation is by, as the card credits it. Unknown keys show as-is. */
const SOURCE_NAMES: Record<string, { pa: string; en: string; hi?: string }> = {
  ss: { pa: "ਪ੍ਰੋ. ਸਾਹਿਬ ਸਿੰਘ", en: "Prof. Sahib Singh", hi: "प्रो. साहिब सिंह" },
  ft: { pa: "ਫ਼ਰੀਦਕੋਟ ਟੀਕਾ", en: "Faridkot Teeka" },
  ms: { pa: "ਡਾ. ਮਨਮੋਹਨ ਸਿੰਘ", en: "Dr. Manmohan Singh" },
  ssk: { pa: "ਸੰਤ ਸਿੰਘ ਖ਼ਾਲਸਾ", en: "Sant Singh Khalsa" },
  bdb: { pa: "ਬਾਣੀਡੀਬੀ", en: "BaniDB" },
};

export function sourceName(key: string, lang: Meaning): string {
  const names = SOURCE_NAMES[key];
  return names?.[lang] ?? names?.en ?? key;
}

/**
 * The viakhya paragraph: the Punjabi teeka of every verse, run together.
 * Prefers Prof. Sahib Singh (what shared Hukamnama images use); verses with
 * only another teeka (the heading line, usually) are left out of it, so the
 * paragraph has one author and the card can name them.
 */
export function viakhya(verses: readonly Verse[]): { text: string; source: string } | null {
  const by = (source: string) =>
    verses.flatMap((v) => (v.translations.pa?.source === source ? [v.translations.pa.text] : []));
  for (const source of ["ss", "ft", "bdb", "ms"]) {
    const parts = by(source);
    if (parts.length) return { text: normalizeText(parts.join(" ")), source };
  }
  return null;
}

/**
 * What the shabad means, verse by verse, by one author: Prof. Sahib Singh in Punjabi and
 * Hindi, BaniDB in English. Headings are left out.
 */
export function explanation(
  verses: readonly Verse[],
  lang: Meaning,
): { parts: string[]; source: string } | null {
  const all = verses.flatMap((v) => {
    const t = v.translations[lang];
    return t && !isHeading(v.gurmukhi) ? [t] : [];
  });
  const source = (all.find((t) => t.source === "ss") ?? all[0])?.source;
  if (!source) return null;
  const parts = all.filter((t) => t.source === source).map((t) => normalizeText(t.text));
  // BaniDB's English ends a pada with its number and "Pause" (||1||Pause||), and its Hindi
  // runs sentences together (हैं।मैं).
  const clean = (s: string) =>
    lang === "en"
      ? s.replace(/\s*\|\|(\s*(\d+|Pause)\s*\|\|)+/g, "")
      : lang === "hi"
        ? s.replace(/।(?=[^\s।\d०-९])/g, "। ")
        : s;
  return { parts: parts.map(clean), source };
}

/** The English translation as one paragraph, with its source. */
export function english(verses: readonly Verse[]): { text: string; source: string } | null {
  const e = explanation(verses, "en");
  return e && { text: e.parts.join(" "), source: e.source };
}

/** Verses' text as `count` paragraphs of about the same length, none split inside a verse. */
export function paginate(parts: readonly string[], count: number): string[] {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const pages: string[][] = Array.from({ length: count }, () => []);
  let seen = 0;
  for (const p of parts) {
    pages[Math.min(count - 1, Math.floor(((seen + p.length / 2) / total) * count))]!.push(p);
    seen += p.length;
  }
  return pages.map((page) => page.join(" "));
}

const MONTHS = [
  "ਜਨਵਰੀ",
  "ਫ਼ਰਵਰੀ",
  "ਮਾਰਚ",
  "ਅਪ੍ਰੈਲ",
  "ਮਈ",
  "ਜੂਨ",
  "ਜੁਲਾਈ",
  "ਅਗਸਤ",
  "ਸਤੰਬਰ",
  "ਅਕਤੂਬਰ",
  "ਨਵੰਬਰ",
  "ਦਸੰਬਰ",
];
const WEEKDAYS = ["ਐਤਵਾਰ", "ਸੋਮਵਾਰ", "ਮੰਗਲਵਾਰ", "ਬੁੱਧਵਾਰ", "ਵੀਰਵਾਰ", "ਸ਼ੁੱਕਰਵਾਰ", "ਸ਼ਨਿੱਚਰਵਾਰ"];

/** "2026-12-01" → "ਮੰਗਲਵਾਰ, ੧ ਦਸੰਬਰ ੨੦੨੬". The date is the Amritsar date, so no time zone. */
export function punjabiDate(date: Day["date"]): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]!;
  return `${weekday}, ${toGurmukhiDigits(d)} ${MONTHS[m - 1]} ${toGurmukhiDigits(y)}`;
}

/** 83.4 → "1:23". */
export function timestamp(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
