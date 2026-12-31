import { Dialog } from "@base-ui/react/dialog";
import {
  type Chapter,
  chapterAt,
  type Day,
  formatTime,
  leadVerse,
  rahaoVerses,
  shareContent,
  timingIndexAt,
  type Translation,
  translatorName,
} from "@dh/core";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, ListOrdered } from "lucide-react";
import { useEffect, useRef } from "react";

import { Gurbani, VerseWords } from "@/components/ang-page";
import { Transport, usePlayerNote } from "@/components/listen";
import { SeekBar } from "@/components/seek-bar";
import { ShareButton } from "@/components/share-button";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { getPlayerState, litVerse, player, usePlayer } from "@/lib/player";
import { longDate } from "@/lib/shabad";
import { useSettings } from "@/lib/use-settings";
import { cn } from "@/lib/utils";

/**
 * Now Playing: full screen, always the dark palette, one big line at a time with the lines
 * before and after dimmed: the line being read (recitation) or explained (Katha). Base UI's
 * Dialog gives it the focus trap and Escape.
 */
export function NowPlaying({
  day,
  open,
  onOpenChange,
}: {
  day: Day;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const kind = usePlayer((s) => s.track?.kind);
  const trackDate = usePlayer((s) => s.track?.date);
  const here = trackDate === day.date;

  return (
    <Dialog.Root open={open && Boolean(kind)} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Popup
          className={cn(
            "dark fixed inset-0 z-50 flex flex-col bg-background text-foreground outline-none",
            "transition-[opacity,transform] duration-200 ease-out data-ending-style:translate-y-4 data-ending-style:opacity-0 data-starting-style:translate-y-4 data-starting-style:opacity-0",
          )}
        >
          <header className="flex items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
            <Dialog.Close
              render={<Button variant="ghost" size="icon" />}
              aria-label="Close Now Playing"
            >
              <ChevronDown className="size-5" />
            </Dialog.Close>
            <Dialog.Title className="min-w-0 flex-1 truncate text-center text-sm font-medium text-muted-foreground">
              {/* Opens the page of the day that is playing. */}
              <Dialog.Close
                nativeButton={false}
                render={<Link to="/$date" params={{ date: trackDate ?? day.date }} />}
                className="inline-flex items-center gap-1 hover:text-foreground"
              >
                {kind === "katha" ? "Katha" : "Hukamnama"} · {longDate(trackDate ?? day.date)}
                <ChevronRight className="size-4" />
              </Dialog.Close>
            </Dialog.Title>
            {here ? <MomentShare day={day} /> : <span className="size-9" />}
          </header>
          {here && kind && <Stage day={day} kind={kind} />}
          {!here && (
            <p className="flex-1 p-6 text-center text-muted-foreground">
              Playing the recording for {trackDate}.
            </p>
          )}
          {kind && (
            <footer className="mx-auto flex w-full max-w-xl flex-col gap-4 px-6 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              <SeekBar label={kind === "katha" ? "Katha position" : "Recitation position"} />
              {/* The line or chapter list sits with the controls, left of the transport. */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="justify-self-start">
                  {here && <StopList day={day} kind={kind} />}
                </div>
                <Transport kind={kind} />
                <span />
              </div>
            </footer>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Which stop is playing: the line being read, or the Katha chapter running. */
function stopIndex(s: ReturnType<typeof getPlayerState>, kind: "recitation" | "katha"): number {
  if (kind === "recitation") return s.track?.lines ? timingIndexAt(s.track.lines, s.position) : -1;
  const chapters = s.track?.chapters;
  const current = chapters ? chapterAt(chapters, s.position) : null;
  return chapters && current ? chapters.indexOf(current) : -1;
}

/** One stretch on the stage: a verse of the shabad, or (Katha) a labelled stretch. */
type Stop = { start: number; verse?: number; label?: string };

const FULL_READING = "Reading the full shabad";
/** The aligner's own label for the Giani reading the whole shabad is longer. */
const nameOf = (stop: Pick<Chapter, "label">) =>
  stop.label && /in full/i.test(stop.label) ? FULL_READING : stop.label;

/**
 * The stage, the same for both recordings: one big line, the ones before and after dimmed,
 * each a button that goes there. For the recitation that's the line being read (the reading's
 * order, repeats and all); for the Katha it's the line the Giani is explaining. The full list
 * sits behind a button.
 */
function Stage({ day, kind }: { day: Day; kind: "recitation" | "katha" }) {
  const stops = usePlayer((s): readonly Stop[] | undefined =>
    kind === "recitation" ? s.track?.lines : s.track?.chapters,
  );
  const index = usePlayer((s) => stopIndex(s, kind));
  // Not loaded yet, so whether its lines can light isn't known.
  const unproven = usePlayer((s) => Boolean(s.track?.unproven));
  const settings = useSettings();
  const rahao = rahaoVerses(day.verses);
  // A new line starts at the top of the stage, however far down the last one was read.
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    stage.current?.scrollTo(0, 0);
  }, [index]);

  if (!stops?.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        {!unproven && (
          <p className="max-w-md text-muted-foreground">
            {kind === "recitation" ? "Read-along" : "Following the Katha line by line"} isn't ready
            for this recording yet. The audio plays as usual.
          </p>
        )}
        <Caption day={day} />
      </div>
    );
  }

  const current = index >= 0 ? stops[index]! : null;
  // Until the Giani takes up a line, the Rahao, the shabad's centre, holds the Katha's stage:
  // while it is still beginning (a minute or more on some days), and while he reads the whole
  // shabad through (a labelled chapter with no one verse).
  const shownIndex = current?.verse ?? (kind === "katha" ? leadVerse(day.verses) : null);
  const verse = shownIndex !== null ? day.verses[shownIndex] : undefined;
  const { en, pa } = verse?.translations ?? {};
  const caption =
    kind !== "katha"
      ? null
      : !current
        ? "The Katha begins shortly…"
        : current.verse !== undefined
          ? "Now explaining"
          : nameOf(current);

  return (
    // A long line with its meanings can be taller than a phone: then it scrolls (and nothing
    // shrinks, or the big line would lie over the ones around it).
    <div
      ref={stage}
      className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center-safe gap-5 overflow-y-auto px-6 text-center *:shrink-0"
    >
      <StopButton day={day} stop={stops[index - 1]} />
      <div aria-live="polite" className="flex min-h-[8rem] flex-col justify-center gap-3">
        {caption && <p className="text-xs text-subtle-foreground">{caption}</p>}
        {verse ? (
          <>
            <Gurbani
              key={`${index}`}
              verse={verse}
              rahao={rahao.has(shownIndex!)}
              className="animate-in text-[calc(2rem*var(--gurbani-scale,1))] leading-snug duration-200 fade-in sm:text-[calc(2.5rem*var(--gurbani-scale,1))]"
            />
            {settings.english && en && <Meaning t={en} lang="en" />}
            {settings.punjabi && pa && <Meaning t={pa} lang="pa" />}
          </>
        ) : (
          <p className="text-muted-foreground">The reading begins shortly…</p>
        )}
      </div>
      <StopButton day={day} stop={stops[index + 1]} />
      <Caption day={day} />
    </div>
  );
}

/** What the line means, and whose words those are. */
function Meaning({ t, lang }: { t: Translation; lang: "en" | "pa" }) {
  const by = translatorName(t.source);
  return (
    <p
      lang={lang}
      className={cn(
        "mx-auto max-w-[44ch] text-base text-muted-foreground sm:text-lg",
        lang === "pa" && "font-gurmukhi",
      )}
    >
      {t.text}
      {by && (
        <span lang="en" className="ml-1.5 font-sans text-xs whitespace-nowrap">
          ({by})
        </span>
      )}
    </p>
  );
}

function StopButton({ day, stop }: { day: Day; stop: Stop | undefined }) {
  const verse = stop?.verse !== undefined ? day.verses[stop.verse] : undefined;
  if (!stop) return <div className="min-h-15" />;
  return (
    <button
      type="button"
      onClick={() => player.seek(stop.start)}
      className="mx-auto flex min-h-15 flex-col items-center rounded-lg px-4 py-1 text-muted-foreground opacity-78 transition-opacity hover:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="text-xs tabular-nums">{formatTime(stop.start)}</span>
      <span
        lang={verse && "pa"}
        className={cn(
          "line-clamp-2",
          verse ? "gurbani font-gurmukhi text-lg font-semibold sm:text-xl" : "text-base",
        )}
      >
        {verse ? <VerseWords verse={{ ...verse, visraam: [] }} /> : nameOf(stop)}
      </span>
    </button>
  );
}

/**
 * Where this is, or what has just happened to the recording and what can be done about it. As
 * tall either way, so the lines above don't move.
 */
function Caption({ day }: { day: Day }) {
  const verse = usePlayer((s) => litVerse(s, day.date));
  const failed = usePlayer((s) => s.failed);
  const note = usePlayerNote();
  return (
    <div className="flex min-h-8 shrink-0 items-center justify-center gap-3 text-xs text-subtle-foreground">
      <p role={failed ? "alert" : undefined}>
        {note?.text ??
          `${verse === null ? "" : `Line ${verse + 1} of ${day.verses.length} · `}Ang ${day.shabad.ang} · ${longDate(day.date)}`}
      </p>
      {note && (
        <Button variant="secondary" size="sm" className="rounded-full" onClick={note.act}>
          {note.button}
        </Button>
      )}
    </div>
  );
}

/**
 * The lines (recitation: each verse once, at its first reading) or chapters (Katha), with
 * their times, in a popover: for jumping, kept out of the way of listening.
 */
function StopList({ day, kind }: { day: Day; kind: "recitation" | "katha" }) {
  // `?? []` outside the selector: a new array from inside it on every read loops forever.
  const stops: readonly Stop[] =
    usePlayer((s) => (kind === "recitation" ? s.track?.lines : s.track?.chapters)) ?? [];
  const index = usePlayer((s) => stopIndex(s, kind));
  if (!stops.length) return null;
  const items =
    kind === "recitation"
      ? stops.filter((s, i) => stops.findIndex((o) => o.verse === s.verse) === i)
      : stops;
  const currentVerse = stops[index]?.verse;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs">
            <ListOrdered className="size-3.5" />
            {kind === "recitation" ? "Lines" : "Chapters"}
          </Button>
        }
      />
      <PopoverContent className="dark max-h-[60dvh] w-[min(26rem,90vw)] overflow-y-auto p-1">
        <PopoverTitle className="px-2 pt-1 pb-1.5 text-xs font-semibold text-subtle-foreground">
          {kind === "recitation" ? "Jump to a line" : "Jump to a chapter"}
        </PopoverTitle>
        <ol>
          {items.map((c) => {
            const on = kind === "recitation" ? c.verse === currentVerse : c === stops[index];
            const text = c.verse !== undefined ? day.verses[c.verse]?.gurmukhi : c.label;
            return (
              <li key={`${c.start}`}>
                <button
                  type="button"
                  aria-current={on || undefined}
                  onClick={() => {
                    player.seek(c.start);
                    if (!getPlayerState().playing) player.play();
                  }}
                  className={cn(
                    "flex w-full items-baseline gap-3 rounded-md px-2 py-2 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
                    on && "bg-accent",
                  )}
                >
                  <span className="w-12 shrink-0 text-xs text-subtle-foreground tabular-nums">
                    {formatTime(c.start)}
                  </span>
                  <span
                    lang={c.verse !== undefined ? "pa" : "en"}
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      c.verse !== undefined ? "font-gurmukhi font-semibold text-verse" : "text-sm",
                    )}
                  >
                    {text}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </PopoverContent>
    </Popover>
  );
}

/** Share this moment: the line playing, with a link that cues the audio at this second. */
function MomentShare({ day }: { day: Day }) {
  const kind = usePlayer((s) => s.track?.kind);
  const verse = usePlayer((s) => litVerse(s, day.date));
  const t = usePlayer((s) => Math.floor(s.position));
  const audio = kind === "katha" ? kind : undefined;
  return (
    <ShareButton
      variant="ghost"
      size="icon"
      content={shareContent(day, { t, audio }, verse ?? undefined)}
      label="Share this moment"
    />
  );
}
