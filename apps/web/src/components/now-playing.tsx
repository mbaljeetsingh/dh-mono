import { Dialog } from "@base-ui/react/dialog";
import type { Day } from "@dh/core";
import { ChevronDown, Share2 } from "lucide-react";
import { useEffect, useRef } from "react";

import { Gurbani } from "@/components/ang-page";
import { Transport } from "@/components/listen";
import { SeekBar } from "@/components/seek-bar";
import { ShareMenu } from "@/components/share-menu";
import { Button } from "@/components/ui/button";
import { dayUrl } from "@/lib/deep-link";
import { getPlayerState, litVerse, player, usePlayer } from "@/lib/player";
import { longDate, rahaoVerses } from "@/lib/shabad";
import { lineShare } from "@/lib/share";
import { chapterAt, formatTime, timingIndexAt } from "@/lib/timeline";
import { useSettings } from "@/lib/use-settings";
import { cn } from "@/lib/utils";

/**
 * Now Playing: full screen, always the dark palette, one big line at a time with the lines
 * before and after dimmed (recitation), or the line being explained and the chapters
 * (Katha). Base UI's Dialog gives it the focus trap and Escape.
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
              {kind === "katha" ? "Katha" : "Hukamnama"} · {day.place.name}
            </Dialog.Title>
            {here ? <MomentShare day={day} /> : <span className="size-9" />}
          </header>
          {here && kind === "recitation" && <LineStage day={day} />}
          {here && kind === "katha" && <KathaStage day={day} />}
          {!here && (
            <p className="flex-1 p-6 text-center text-muted-foreground">
              Playing the recording for {trackDate}.
            </p>
          )}
          {kind && (
            <footer className="mx-auto flex w-full max-w-xl flex-col gap-4 px-6 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              <SeekBar label={kind === "katha" ? "Katha position" : "Recitation position"} />
              <Transport kind={kind} />
            </footer>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** One big line, the lines either side dimmed. The order is the reading's, repeats and all. */
function LineStage({ day }: { day: Day }) {
  const lines = usePlayer((s) => s.track?.lines);
  const index = usePlayer((s) => (s.track?.lines ? timingIndexAt(s.track.lines, s.position) : -1));
  const settings = useSettings();
  const rahao = rahaoVerses(day.verses);

  if (!lines?.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        <p className="text-muted-foreground">
          Read-along isn't available for this recording: its line timings don't match the file
          Darbar Sahib has up now.
        </p>
      </div>
    );
  }

  const current = index >= 0 ? lines[index]!.verse : null;
  const prev = index >= 1 ? lines[index - 1]!.verse : null;
  const next = lines[index + 1]?.verse ?? null;
  const verse = current !== null ? day.verses[current]! : null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 overflow-hidden px-6 text-center">
      <Dim day={day} verse={prev} />
      <div aria-live="polite" className="flex min-h-[8rem] flex-col justify-center gap-3">
        {verse ? (
          <>
            <Gurbani
              key={current}
              verse={verse}
              rahao={rahao.has(current!)}
              className="animate-in text-[calc(2rem*var(--gurbani-scale,1))] leading-snug duration-200 fade-in sm:text-[calc(2.5rem*var(--gurbani-scale,1))]"
            />
            {settings.english && verse.translations.en && (
              <p className="mx-auto max-w-[44ch] text-base text-muted-foreground sm:text-lg">
                {verse.translations.en.text}
              </p>
            )}
          </>
        ) : (
          <p className="text-muted-foreground">The reading begins shortly…</p>
        )}
      </div>
      <Dim day={day} verse={next} />
      <p className="text-xs text-subtle-foreground">
        {current !== null ? `Line ${current + 1} of ${day.verses.length} · ` : ""}Ang{" "}
        {day.shabad.ang} · {longDate(day.date)}
      </p>
    </div>
  );
}

function Dim({ day, verse }: { day: Day; verse: number | null }) {
  if (verse === null) return <div className="min-h-[2.5rem]" />;
  return (
    <p
      lang="pa"
      aria-hidden
      className="line-clamp-2 min-h-[2.5rem] font-gurmukhi text-lg font-semibold text-verse opacity-35 sm:text-xl"
    >
      {day.verses[verse]!.gurmukhi}
    </p>
  );
}

/** Katha: the line the Giani is explaining now, and the chapters to jump between. */
function KathaStage({ day }: { day: Day }) {
  const chapters = usePlayer((s) => s.track?.chapters);
  const current = usePlayer((s) =>
    s.track?.chapters ? chapterAt(s.track.chapters, s.position) : null,
  );
  const settings = useSettings();
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    list.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [current]);

  if (!chapters?.length) {
    return (
      <p className="flex-1 px-6 pt-10 text-center text-muted-foreground">
        Chapters aren't available for this recording: they don't match the file Darbar Sahib has up
        now.
      </p>
    );
  }
  const verse = current?.verse !== undefined ? day.verses[current.verse] : null;

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col gap-5 px-6">
      <section aria-live="polite" className="flex flex-col gap-2 pt-4 text-center">
        <p className="text-xs text-subtle-foreground">
          {current
            ? `Now explaining · since ${formatTime(current.start)}`
            : "Before the Katha begins"}
        </p>
        {verse ? (
          <>
            <Gurbani
              verse={verse}
              className="text-[calc(1.75rem*var(--gurbani-scale,1))] leading-snug"
            />
            {settings.english && verse.translations.en && (
              <p className="text-muted-foreground">{verse.translations.en.text}</p>
            )}
          </>
        ) : (
          current?.label && <p className="text-xl font-semibold">{current.label}</p>
        )}
      </section>
      <section aria-labelledby="chapters-heading" className="flex min-h-0 flex-1 flex-col gap-2">
        <h3
          id="chapters-heading"
          className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase"
        >
          Chapters
        </h3>
        <ol ref={list} className="-mx-2 min-h-0 flex-1 overflow-y-auto">
          {chapters.map((c) => {
            const on = c === current;
            const text = c.verse !== undefined ? day.verses[c.verse]?.gurmukhi : c.label;
            return (
              <li key={c.start}>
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
                  <span className="w-14 shrink-0 text-xs text-subtle-foreground tabular-nums">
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
                  {on && <span className="size-2 shrink-0 rounded-full bg-highlight" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

/** Share this moment: the line playing, with a link that cues the audio at this second. */
function MomentShare({ day }: { day: Day }) {
  const settings = useSettings();
  const kind = usePlayer((s) => s.track?.kind);
  const verse = usePlayer((s) => litVerse(s, day.date));
  const at = usePlayer((s) => Math.floor(s.position));
  const search = { t: at, ...(kind === "katha" ? { audio: "katha" as const } : {}) };
  const url = dayUrl(day.date, search);
  const content =
    verse !== null
      ? { ...lineShare(day, verse, settings, url) }
      : {
          title: `Hukamnama, ${longDate(day.date)}`,
          text: `Hukamnama, ${longDate(day.date)} · ${day.place.name}`,
          url,
        };
  return (
    <ShareMenu
      title="Share this moment"
      className="dark"
      content={content}
      moment={null}
      image={{ day, verse: verse ?? undefined, format: "line", at }}
      trigger={
        <Button variant="ghost" size="icon" aria-label="Share this moment">
          <Share2 className="size-5" />
        </Button>
      }
    />
  );
}
