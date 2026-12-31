import {
  CREDIT,
  type Day,
  type Translation,
  type Verse,
  type WordPart,
  dayName,
  isHeading,
  isVerseMark,
  moonOn,
  nanakshahiDate,
  rahaoVerses,
  sourceName,
  toGurmukhiDigits,
  translatorName,
  wordsWithVisraam,
} from "@dh/core";
import { Ellipsis } from "lucide-react";
import { Fragment, useEffect, useRef } from "react";

import { getPlayerState, litVerse, usePlayer } from "@/lib/player";
import { cn } from "@/lib/utils";

/**
 * The day's shabad with the Ang and Raag at the top. No border: frames are for share images.
 *
 * Both views and every translation and transliteration are always rendered; the reader's
 * settings, as attributes on <html>, decide with CSS which show (styles.css). So the
 * cached HTML is the same for everyone and nothing flashes while the page loads.
 */
export function AngPage({
  day,
  onOpenLine,
  pointedLine,
}: {
  day: Day;
  /** Open the line sheet for a verse. */
  onOpenLine: (verse: number) => void;
  /** A verse a link pointed at (`?line=`), marked once and scrolled to. */
  pointedLine: number | null;
}) {
  const { shabad, verses } = day;
  const rahao = rahaoVerses(verses);
  const sources = {
    en: mainSource(verses.map((v) => v.translations.en)),
    pa: mainSource(verses.map((v) => v.translations.pa)),
  };
  const headingIndex = verses[0] && isHeading(verses[0].gurmukhi) ? 0 : -1;
  const lit = usePlayer((s) => litVerse(s, day.date));
  const leaf = useRef<HTMLElement>(null);

  useFollow(leaf, lit, day.date);
  useEffect(() => {
    if (pointedLine === null) return;
    const el = leaf.current?.querySelector(`.view-lines [data-verse="${pointedLine}"]`);
    el?.scrollIntoView({ block: "center" });
  }, [pointedLine]);

  // A click on a line opens its sheet, unless the reader was selecting text to copy.
  function open(verse: number) {
    if (window.getSelection()?.isCollapsed === false) return;
    onOpenLine(verse);
  }

  return (
    <article
      ref={leaf}
      className="ang-leaf mx-auto flex w-full max-w-[640px] flex-col gap-3 px-4 pt-0 pb-6 sm:px-10"
    >
      <header className="flex flex-col items-center gap-2">
        <WhatDay date={day.date} />
        <p className="shabad-info flex flex-wrap justify-center gap-x-2.5 px-6 sm:px-0 font-gurmukhi text-sm font-medium text-muted-foreground">
          <span lang="pa">ਅੰਗ {toGurmukhiDigits(shabad.ang)}</span>
          <span aria-hidden>·</span>
          <span lang="pa">{shabad.raag.gurmukhi}</span>
          <span aria-hidden>·</span>
          <span lang={shabad.writer.gurmukhi ? "pa" : "en"}>
            {shabad.writer.gurmukhi ?? shabad.writer.english}
          </span>
        </p>
        <h1 className="sr-only">
          Hukamnama, Ang {shabad.ang}, {shabad.raag.english}, {shabad.writer.english}
        </h1>
        <div className="ang-rule mx-auto w-1/3" />
      </header>

      <ol className="view-lines flex flex-col gap-1.5">
        {verses.map((verse, i) => (
          <li
            key={verse.id}
            data-verse={i}
            data-lit={lit === i || undefined}
            data-pointed={pointedLine === i || undefined}
            className="verse-line group relative flex cursor-pointer flex-col gap-1 rounded-r-md px-3 py-2 text-center"
            onClick={() => open(i)}
          >
            <Gurbani verse={verse} rahao={rahao.has(i)} className="gurbani-line" />
            {verse.transliterations.en && (
              <p lang="en" className="tr-en text-[0.85rem] text-subtle-foreground italic">
                {verse.transliterations.en}
              </p>
            )}
            {verse.transliterations.hi && (
              <p lang="hi" className="tr-hi text-[0.9rem] text-subtle-foreground">
                {verse.transliterations.hi}
              </p>
            )}
            {verse.translations.en && (
              <TranslationLine t={verse.translations.en} main={sources.en} lang="en" />
            )}
            {verse.translations.pa && (
              <TranslationLine t={verse.translations.pa} main={sources.pa} lang="pa" />
            )}
            {/* Mouse and touch open the sheet from anywhere on the line; keyboards get this. */}
            <button
              type="button"
              className="absolute top-1.5 right-0 grid size-7 place-items-center rounded-md text-subtle-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-accent focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              aria-label={`Line ${i + 1}: translations, timings and sharing`}
              onClick={(e) => {
                e.stopPropagation();
                onOpenLine(i);
              }}
            >
              <Ellipsis className="size-4" />
            </button>
          </li>
        ))}
      </ol>

      <div className="view-page flex flex-col gap-2">
        {headingIndex === 0 && (
          <Gurbani verse={verses[0]!} className="gurbani-page-heading text-center" />
        )}
        {/* One justified block, the way the shabad sits on the Ang. Words stay apart
            (padchhed) for readability unless Larivaar is on. */}
        <p
          lang="pa"
          className="gurbani gurbani-page text-justify font-gurmukhi font-semibold text-verse [text-align-last:center]"
        >
          {verses.map((verse, i) =>
            i === headingIndex ? null : (
              <Fragment key={verse.id}>
                <span
                  data-verse={i}
                  data-lit={lit === i || undefined}
                  className="verse-inline cursor-pointer rounded-sm focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                  role="button"
                  tabIndex={0}
                  onClick={() => open(i)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    onOpenLine(i);
                  }}
                >
                  <Gurbani verse={verse} rahao={rahao.has(i)} inline />
                </span>{" "}
              </Fragment>
            ),
          )}
        </p>
      </div>

      <footer className="mt-2 flex flex-col items-center gap-0.5 text-center text-xs text-subtle-foreground">
        {sources.en && translatorName(sources.en) && (
          <p className="t-en only-lines">English translation: {translatorName(sources.en)}</p>
        )}
        {sources.pa && (
          <p className="t-pa only-lines">
            <span lang="pa" className="font-gurmukhi">
              ਪੰਜਾਬੀ ਟੀਕਾ
            </span>
            : {sourceName(sources.pa)}
          </p>
        )}
        <p>{CREDIT}</p>
      </footer>
    </article>
  );
}

/**
 * What day it is in SGPC's Jantri: a Gurpurab, Sangrand or other day by its name, then the
 * Nanakshahi date. Nothing for days before the Jantris we hold. Kept clear of the download
 * and share buttons at the page's corners.
 */
function WhatDay({ date }: { date: string }) {
  const name = dayName(date);
  const nanakshahi = nanakshahiDate(date);
  const moon = moonOn(date);
  if (!nanakshahi) return null;
  return (
    <div className="flex flex-col items-center gap-0.5 px-7 text-center sm:px-4">
      {name && <p className="text-sm leading-snug font-semibold text-balance">{name.text}</p>}
      <p className="text-xs text-subtle-foreground">
        <span aria-hidden lang="pa" className="font-gurmukhi text-[0.8rem]">
          {nanakshahi.pa}
        </span>
        <span className="sr-only">{nanakshahi.en}</span>
        {moon && ` · ${moon}`}
      </p>
    </div>
  );
}

/**
 * Keep the lit line in view while it plays, without fighting the reader: only when it has
 * left the screen, and not within a few seconds of the reader scrolling themselves.
 */
function useFollow(leaf: React.RefObject<HTMLElement | null>, lit: number | null, date: string) {
  const lastUserScroll = useRef(0);
  /** A line has lit since this day was opened. */
  const hasLit = useRef(false);
  useEffect(() => {
    lastUserScroll.current = 0;
    hasLit.current = false;
    const mark = () => (lastUserScroll.current = Date.now());
    window.addEventListener("wheel", mark, { passive: true });
    window.addEventListener("touchmove", mark, { passive: true });
    return () => {
      window.removeEventListener("wheel", mark);
      window.removeEventListener("touchmove", mark);
    };
  }, [date]);
  useEffect(() => {
    if (lit === null) return;
    const first = !hasLit.current;
    hasLit.current = true;
    if (Date.now() - lastUserScroll.current < 4000) return;
    // A link's line lights once its file has loaded, perhaps seconds after the page: a reader
    // who has scrolled on by then stays where they are.
    const { playing, starting } = getPlayerState();
    if (first && lastUserScroll.current && !playing && !starting) return;
    const view = document.documentElement.dataset.view === "page" ? "view-page" : "view-lines";
    const el = leaf.current?.querySelector<HTMLElement>(`.${view} [data-verse="${lit}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top >= 64 && r.bottom <= window.innerHeight - 96) return;
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" });
  }, [leaf, lit]);
}

/** A verse in bold Khalsa blue, visraam words coloured. */
export function Gurbani({
  verse,
  rahao = false,
  inline = false,
  className,
}: {
  verse: Pick<Verse, "gurmukhi" | "visraam">;
  rahao?: boolean;
  inline?: boolean;
  className?: string;
}) {
  const Tag = inline ? "span" : "p";
  return (
    <Tag
      lang="pa"
      className={cn(
        "gurbani font-gurmukhi text-verse",
        rahao ? "font-extrabold" : inline ? "font-semibold" : "font-bold",
        className,
      )}
    >
      <VerseWords verse={verse} justified={inline} />
    </Tag>
  );
}

/**
 * A verse's words: amber the main pause, green the shorter. Word gaps are their own spans so
 * Larivaar can close them up with CSS. A closing ॥ keeps to its word's row, except in the
 * Ang's justified block.
 */
export function VerseWords({
  verse,
  justified = false,
}: {
  verse: Pick<Verse, "gurmukhi" | "visraam">;
  justified?: boolean;
}) {
  // Each word with the marks that close it.
  const words: WordPart[][] = [];
  for (const word of wordsWithVisraam(verse)) {
    const last = words.at(-1);
    if (last && !justified && isVerseMark(word.text)) last.push(word);
    else words.push([word]);
  }
  const gap = <span className="w-sep"> </span>;
  return words.map(([word, ...marks], i) => (
    <Fragment key={i}>
      {i > 0 && gap}
      {marks.length ? (
        <span className="whitespace-nowrap">
          <Word {...word!} />
          {marks.map((mark, m) => (
            <Fragment key={m}>
              {gap}
              <Word {...mark} />
            </Fragment>
          ))}
        </span>
      ) : (
        <Word {...word!} />
      )}
    </Fragment>
  ));
}

function Word({ text, visraam }: WordPart) {
  if (!visraam) return text;
  return <span className={visraam === "main" ? "vis-main" : "vis-secondary"}>{text}</span>;
}

function TranslationLine({
  t,
  main,
  lang,
}: {
  t: Translation;
  main: string | undefined;
  lang: "en" | "pa";
}) {
  return (
    <p
      lang={lang}
      className={cn(
        "mx-auto max-w-[52ch] text-pretty",
        lang === "en"
          ? "t-en text-[calc(0.9rem*var(--gurbani-scale,1))] leading-snug text-muted-foreground"
          : "t-pa font-gurmukhi text-[calc(0.95rem*var(--gurbani-scale,1))] leading-normal text-teeka",
      )}
    >
      {t.text}
      {/* The footer names the page's main source; a verse from another source says so here. */}
      {t.source !== main && translatorName(t.source) && (
        <span className="ml-1.5 font-sans text-[0.7rem] whitespace-nowrap text-subtle-foreground">
          ({translatorName(t.source)})
        </span>
      )}
    </p>
  );
}

/** The source most verses use, which the footer names once. */
function mainSource(ts: (Translation | undefined)[]): string | undefined {
  const counts = new Map<string, number>();
  for (const t of ts) if (t) counts.set(t.source, (counts.get(t.source) ?? 0) + 1);
  return [...counts].toSorted((a, b) => b[1] - a[1])[0]?.[0];
}
