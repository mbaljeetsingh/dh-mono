import { Dialog } from "@base-ui/react/dialog";
import type { Day } from "@dh/core";
import { ChevronDown, ListOrdered, Share2 } from "lucide-react";

import { Gurbani } from "@/components/ang-page";
import { Transport } from "@/components/listen";
import { SeekBar } from "@/components/seek-bar";
import { ShareMenu } from "@/components/share-menu";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { dayUrl } from "@/lib/deep-link";
import { getPlayerState, litVerse, player, usePlayer } from "@/lib/player";
import { longDate, rahaoVerses } from "@/lib/shabad";
import { lineShare } from "@/lib/share";
import { chapterAt, formatTime, timingIndexAt } from "@/lib/timeline";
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
              {kind === "katha" ? "Katha" : "Hukamnama"} · {day.place.name}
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

/**
 * The stage, the same for both recordings: one big line, the ones before and after dimmed.
 * For the recitation that's the line being read (the reading's order, repeats and all); for
 * the Katha it's the line the Giani is explaining. The full list sits behind a button.
 */
function Stage({ day, kind }: { day: Day; kind: "recitation" | "katha" }) {
  const stops = usePlayer((s): readonly Stop[] | undefined =>
    kind === "recitation" ? s.track?.lines : s.track?.chapters,
  );
  const index = usePlayer((s) => stopIndex(s, kind));
  const settings = useSettings();
  const rahao = rahaoVerses(day.verses);

  if (!stops?.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        <p className="max-w-md text-muted-foreground">
          {kind === "recitation" ? "Read-along" : "Following the Katha line by line"} is being
          prepared for this recording. The lines light here once it's ready, usually within minutes;
          the audio plays as usual.
        </p>
      </div>
    );
  }

  const current = index >= 0 ? stops[index]! : null;
  // The Katha opens with the Giani reading the whole shabad (a labelled chapter with no one
  // verse). Show the Rahao line for it, the shabad's centre, under a small caption, rather
  // than an English label where the Gurbani goes.
  const fullReading =
    !!current?.label && current.verse === undefined && /in full/i.test(current.label);
  const shownIndex =
    current?.verse !== undefined ? current.verse : fullReading ? ([...rahao][0] ?? null) : null;
  const verse = shownIndex !== null ? day.verses[shownIndex] : undefined;
  const caption =
    kind !== "katha" || !current
      ? null
      : current.verse !== undefined
        ? "Now explaining"
        : fullReading
          ? "Reading the full shabad"
          : current.label;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 overflow-hidden px-6 text-center">
      <Dim day={day} stop={index >= 1 ? stops[index - 1]! : null} />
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
            {settings.english && verse.translations.en && (
              <p className="mx-auto max-w-[44ch] text-base text-muted-foreground sm:text-lg">
                {verse.translations.en.text}
              </p>
            )}
          </>
        ) : current?.label ? null : (
          <p className="text-muted-foreground">
            {kind === "recitation" ? "The reading begins shortly…" : "The Katha begins shortly…"}
          </p>
        )}
      </div>
      <Dim day={day} stop={stops[index + 1] ?? null} />
      <p className="text-xs text-subtle-foreground">
        {current?.verse !== undefined ? `Line ${current.verse + 1} of ${day.verses.length} · ` : ""}
        Ang {day.shabad.ang} · {longDate(day.date)}
      </p>
    </div>
  );
}

function Dim({ day, stop }: { day: Day; stop: Stop | null }) {
  const text = stop?.verse !== undefined ? day.verses[stop.verse]?.gurmukhi : stop?.label;
  if (!text) return <div className="min-h-[2.5rem]" />;
  return (
    <p
      lang={stop?.verse !== undefined ? "pa" : "en"}
      aria-hidden
      className={cn(
        "line-clamp-2 min-h-[2.5rem] opacity-35",
        stop?.verse !== undefined
          ? "font-gurmukhi text-lg font-semibold text-verse sm:text-xl"
          : "text-base",
      )}
    >
      {text}
    </p>
  );
}

/**
 * The lines (recitation: each verse once, at its first reading) or chapters (Katha), with
 * their times, in a popover: for jumping, kept out of the way of listening.
 */
function StopList({ day, kind }: { day: Day; kind: "recitation" | "katha" }) {
  const stops = usePlayer(
    (s): readonly Stop[] => (kind === "recitation" ? s.track?.lines : s.track?.chapters) ?? [],
  );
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
