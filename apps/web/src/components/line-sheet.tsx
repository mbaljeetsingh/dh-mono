import type { Day } from "@dh/core";
import { Copy, Play, Share2 } from "lucide-react";

import { Gurbani } from "@/components/ang-page";
import { playRecording } from "@/components/listen";
import { copy, ShareMenu, useFlash } from "@/components/share-menu";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { dayUrl } from "@/lib/deep-link";
import { rahaoVerses } from "@/lib/shabad";
import { lineShare, withLink } from "@/lib/share";
import { translatorName } from "@/lib/sources";
import { explanationsOf, formatTime, readingsOf } from "@/lib/timeline";
import type { Recording, Recordings } from "@/lib/use-recordings";
import { useSettings } from "@/lib/use-settings";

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
 * it is read and where the Katha explains it, a play button for each, Copy and Share.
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
  const settings = useSettings();
  const [flash, setFlash] = useFlash();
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
  const share = lineShare(day, index, settings, dayUrl(day.date, { line: index + 1 }));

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

        {/* Where this line is read and where the Katha takes it up, as play buttons; any
            later times sit beside them as small chips. */}
        {(reads.length > 0 || explained.length > 0) && (
          <div className="flex flex-col gap-2">
            {reads.length > 0 && recitation && (
              <PlayAt label="Hukamnama" times={reads} onPick={(t) => play(recitation, t)} />
            )}
            {explained.length > 0 && katha && (
              <PlayAt label="Katha" times={explained} onPick={(t) => play(katha, t)} />
            )}
          </div>
        )}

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
        <Button
          variant="outline"
          onClick={async () => setFlash((await copy(withLink(share))) ? "copy" : "failed")}
        >
          <Copy /> {flash === "copy" ? "Copied" : "Copy"}
        </Button>
        <ShareMenu
          title="Share line"
          content={share}
          image={{ day, verse: index, format: "line" }}
          trigger={
            <Button variant="outline">
              <Share2 /> Share line
            </Button>
          }
        />
        <p role="status" className="sr-only">
          {flash === "copy" ? "Copied" : flash === "failed" ? "Couldn't copy" : ""}
        </p>
      </div>
    </>
  );
}

/** "▶ Hukamnama 2:06" as a button, then any later times as chips: "also 3:20". */
function PlayAt({
  label,
  times,
  onPick,
}: {
  label: string;
  times: number[];
  onPick: (t: number) => void;
}) {
  const [first, ...rest] = times;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button variant="secondary" size="sm" onClick={() => onPick(first!)}>
        <Play /> {label}
        <span className="text-muted-foreground tabular-nums">{formatTime(first!)}</span>
      </Button>
      {rest.length > 0 && <span className="text-xs text-subtle-foreground">also</span>}
      {rest.map((t) => (
        <Button
          key={t}
          variant="ghost"
          size="sm"
          className="h-7 px-2 tabular-nums"
          onClick={() => onPick(t)}
          aria-label={`Play ${label} from ${formatTime(t)}`}
        >
          {formatTime(t)}
        </Button>
      ))}
    </div>
  );
}
