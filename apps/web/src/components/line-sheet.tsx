import { type Day, shareContent } from "@dh/core";
import { Play } from "lucide-react";

import { Gurbani } from "@/components/ang-page";
import { playRecording } from "@/components/listen";
import { ShareButton } from "@/components/share-button";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { rahaoVerses } from "@/lib/shabad";
import { translatorName } from "@/lib/sources";
import { explanationsOf, formatTime, readingsOf } from "@/lib/timeline";
import type { Recording, Recordings } from "@/lib/use-recordings";

const TRANSLATIONS = [
  { key: "en", label: "English", lang: "en" },
  { key: "pa", label: "ਪੰਜਾਬੀ ਟੀਕਾ", lang: "pa" },
  { key: "hi", label: "हिन्दी", lang: "hi" },
  { key: "es", label: "Español", lang: "es" },
] as const;

// Transliterations carry no source key in the Day file; they all come from BaniDB, which
// the page footer names once.
const TRANSLITERATIONS = [
  { key: "en", label: "English transliteration", lang: "en" },
  { key: "hi", label: "Hindi transliteration", lang: "hi" },
  { key: "ur", label: "Shahmukhi", lang: "ur" },
  { key: "ipa", label: "IPA", lang: "und" },
] as const;

/**
 * Everything about one line: every translation and transliteration with its source, where
 * it is read and where the Katha explains it, and in the footer Play and Share.
 */
export function LineSheet({
  day,
  verse: index,
  recordings,
  onClose,
}: {
  day: Day;
  verse: number | null;
  recordings: Recordings;
  onClose: () => void;
}) {
  return (
    <Sheet open={index !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="bottom" closeLabel="Close line">
        {index !== null && (
          <LineBody day={day} index={index} recordings={recordings} onPlay={onClose} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function LineBody({
  day,
  index,
  recordings,
  onPlay,
}: {
  day: Day;
  index: number;
  recordings: Recordings;
  /** Playing closes the sheet, so the lit line can be seen on the page. */
  onPlay: () => void;
}) {
  function play(rec: Recording | undefined, at: number | undefined) {
    if (!rec) return;
    playRecording(day, rec, at);
    onPlay();
  }
  const verse = day.verses[index]!;
  const recitation = recordings.recitation;
  const katha = recordings.katha;
  // Timestamps only when they belong to the files up now: they are also links into them.
  const reads =
    recitation?.state === "timed" && recitation.audio.lines
      ? readingsOf(recitation.audio.lines, index)
      : [];
  const explained =
    katha?.state === "timed" && katha.audio.chapters
      ? explanationsOf(katha.audio.chapters, index)
      : [];

  return (
    <>
      <SheetHeader>
        <SheetTitle>
          Line {index + 1} of {day.verses.length}
        </SheetTitle>
        <SheetDescription>
          Ang {day.shabad.ang} · {day.shabad.raag.english}
        </SheetDescription>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-4">
        <Gurbani
          verse={verse}
          rahao={rahaoVerses(day.verses).has(index)}
          className="text-center text-[calc(1.5rem*var(--gurbani-scale,1))] leading-snug"
        />

        <dl className="flex flex-col gap-3">
          {TRANSLATIONS.map(({ key, label, lang }) => {
            const t = verse.translations[key];
            if (!t) return null;
            return (
              <div key={key} className="flex flex-col gap-0.5">
                <dt className="text-xs text-subtle-foreground">
                  <span
                    lang={lang === "en" ? undefined : lang}
                    className={key === "pa" ? "font-gurmukhi" : undefined}
                  >
                    {label}
                  </span>
                  {translatorName(t.source) && ` · ${translatorName(t.source)}`}
                </dt>
                <dd lang={lang} className={key === "pa" ? "font-gurmukhi text-teeka" : undefined}>
                  {t.text}
                </dd>
              </div>
            );
          })}
          {TRANSLITERATIONS.map(({ key, label, lang }) => {
            const text = verse.transliterations[key];
            if (!text) return null;
            return (
              <div key={`tr-${key}`} className="flex flex-col gap-0.5">
                <dt className="text-xs text-subtle-foreground">{label}</dt>
                <dd
                  lang={lang}
                  dir={key === "ur" ? "rtl" : undefined}
                  className="text-muted-foreground"
                >
                  {text}
                </dd>
              </div>
            );
          })}
        </dl>
      </SheetBody>
      <div className="flex flex-wrap gap-2 border-t px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {/* Play from the first time the line is read (it plays on through any repeat) and
            from where the Katha first takes it up. */}
        {reads[0] !== undefined && (
          <Button onClick={() => play(recitation, reads[0])}>
            <Play /> Hukamnama{" "}
            <span className="tabular-nums opacity-70">{formatTime(reads[0])}</span>
          </Button>
        )}
        {explained[0] !== undefined && (
          <Button onClick={() => play(katha, explained[0])}>
            <Play /> Katha{" "}
            <span className="tabular-nums opacity-70">{formatTime(explained[0])}</span>
          </Button>
        )}
        <ShareButton
          variant="outline"
          content={shareContent(day, { line: index + 1 }, index)}
          label="Share line"
        >
          Share
        </ShareButton>
      </div>
    </>
  );
}
