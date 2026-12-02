import {
  type Day,
  type Translation,
  type Verse,
  toGurmukhiDigits,
  wordsWithVisraam,
} from "@dh/core";
import { Fragment } from "react";

import { isHeading, rahaoVerses } from "@/lib/shabad";
import { sourceName } from "@/lib/sources";
import { cn } from "@/lib/utils";

export type View = "lines" | "page";
export type Shown = { en: boolean; pa: boolean };

/** The day's shabad set as a leaf of the Saroop: ruled margin, Ang and Raag at the top. */
export function AngPage({ day, view, shown }: { day: Day; view: View; shown: Shown }) {
  const { shabad, verses } = day;
  const rahao = rahaoVerses(verses);
  const sources = {
    en: mainSource(verses.map((v) => v.translations.en)),
    pa: mainSource(verses.map((v) => v.translations.pa)),
  };
  const headingIndex = verses[0] && isHeading(verses[0].gurmukhi) ? 0 : -1;

  return (
    <article className="ang-leaf mx-auto flex w-full max-w-[640px] flex-col gap-3 px-6 pt-8 pb-6 sm:px-10">
      <header className="flex flex-col items-center gap-2">
        <p className="flex flex-wrap justify-center gap-x-2.5 font-gurmukhi text-sm font-medium text-muted-foreground">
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

      {view === "lines" ? (
        <ol className="flex flex-col gap-4">
          {verses.map((verse, i) => (
            <li key={verse.id} className="flex flex-col gap-1 text-center">
              <Gurbani
                verse={verse}
                rahao={rahao.has(i)}
                className="text-[1.375rem] leading-normal"
              />
              {shown.en && verse.translations.en && (
                <TranslationLine t={verse.translations.en} main={sources.en} lang="en" />
              )}
              {shown.pa && verse.translations.pa && (
                <TranslationLine t={verse.translations.pa} main={sources.pa} lang="pa" />
              )}
            </li>
          ))}
        </ol>
      ) : (
        <div className="flex flex-col gap-2">
          {headingIndex === 0 && (
            <Gurbani verse={verses[0]!} className="text-center text-lg leading-normal" />
          )}
          {/* One justified block, the way the shabad sits on the Ang. Words stay apart
              (padchhed) for readability. */}
          <p
            lang="pa"
            className="text-justify font-gurmukhi text-[1.25rem] leading-[1.9] font-semibold text-verse [text-align-last:center]"
          >
            {verses.map((verse, i) =>
              i === headingIndex ? null : (
                <Fragment key={verse.id}>
                  <Gurbani verse={verse} rahao={rahao.has(i)} inline />{" "}
                </Fragment>
              ),
            )}
          </p>
        </div>
      )}

      <footer className="mt-2 flex flex-col items-center gap-0.5 text-center text-xs text-subtle-foreground">
        {view === "lines" && shown.en && sources.en && (
          <p>English translation: {sourceName(sources.en)}</p>
        )}
        {view === "lines" && shown.pa && sources.pa && (
          <p>
            <span lang="pa" className="font-gurmukhi">
              ਪੰਜਾਬੀ ਟੀਕਾ
            </span>
            : {sourceName(sources.pa)}
          </p>
        )}
        <p>Gurbani and translations from BaniDB</p>
      </footer>
    </article>
  );
}

/** A verse in bold Khalsa blue, visraam words coloured: amber the main pause, green the shorter. */
function Gurbani({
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
  const words = wordsWithVisraam(verse);
  return (
    <Tag
      lang="pa"
      className={cn(
        "font-gurmukhi text-verse",
        rahao ? "font-extrabold" : inline ? "font-semibold" : "font-bold",
        className,
      )}
    >
      {words.map((w, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          {w.visraam ? (
            <span className={w.visraam === "main" ? "text-visraam-main" : "text-visraam-secondary"}>
              {w.text}
            </span>
          ) : (
            w.text
          )}
        </Fragment>
      ))}
    </Tag>
  );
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
          ? "text-[0.9rem] leading-snug text-muted-foreground"
          : "font-gurmukhi text-[0.95rem] leading-normal text-teeka",
      )}
    >
      {t.text}
      {/* The footer names the page's main source; a verse from another source says so here. */}
      {t.source !== main && (
        <span className="ml-1.5 font-sans text-[0.7rem] whitespace-nowrap text-subtle-foreground">
          ({sourceName(t.source)})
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
