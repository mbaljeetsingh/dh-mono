import { CARRIED_ON_SEC, type Day, formatTime, timeLeft } from "@dh/core";
import {
  LoaderCircle,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";

import { SeekBar } from "@/components/seek-bar";
import { Button } from "@/components/ui/button";
import { useKathaPlace } from "@/lib/katha-places";
import { getPlayerState, litVerse, player, type TrackKind, usePlayer } from "@/lib/player";
import { shortDate } from "@/lib/shabad";
import { playable, type Recording, type Recordings, trackFor } from "@/lib/use-recordings";
import { cn } from "@/lib/utils";

const LABELS: Record<TrackKind, string> = { recitation: "Hukamnama", katha: "Katha" };

/** Start a recording, or pause/resume it if it's the one loaded. `at` seeks there and plays. */
export function playRecording(day: Day, rec: Recording, at?: number) {
  const { track } = getPlayerState();
  if (track?.date === day.date && track.kind === rec.kind && at === undefined) {
    return player.toggle();
  }
  player.open(trackFor(day, rec), { at });
}

/**
 * What has just happened to the recording, if it needs saying: it couldn't be loaded, or a
 * Katha has carried on from where it was left. With the button that does something about it.
 */
export function usePlayerNote(): { text: string; button: string; act: () => void } | null {
  const failed = usePlayer((s) => s.failed);
  const carriedOn = usePlayer((s) =>
    s.carriedOn !== null && s.position < s.carriedOn + CARRIED_ON_SEC ? s.carriedOn : null,
  );
  if (failed) return { text: FAILED, button: "Try again", act: () => player.play() };
  if (carriedOn === null) return null;
  return {
    text: `Carried on from ${formatTime(carriedOn)}`,
    button: "Start over",
    act: () => player.startOver(),
  };
}

const FAILED = "The recording couldn't be loaded.";

/**
 * The right column on desktop (below the page on phones): the day's two recordings, and
 * when one is playing, a dark "Now playing" stage with the current line and the seek bar.
 */
export function ListenPanel({
  day,
  recordings,
  onOpenNowPlaying,
}: {
  day: Day;
  recordings: Recordings;
  onOpenNowPlaying: () => void;
}) {
  const kinds = (["recitation", "katha"] as const).filter((k) => recordings[k]);

  return (
    <section aria-labelledby="listen-heading" className="flex flex-col gap-3">
      <h2
        id="listen-heading"
        className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase max-lg:sr-only"
      >
        Listen
      </h2>
      {/* Whatever is playing, from this day or another: one player, which changes only when
          another recording is started. */}
      <Stage pageDate={day.date} onOpenNowPlaying={onOpenNowPlaying} />
      {/* Both recordings always show; one that isn't up (yet) is disabled and says why.
          Phones: one slim row of two pills, so the Gurbani starts near the top. */}
      <ul className="flex gap-2 lg:flex-col">
        {kinds.map((k) => (
          <TrackRow key={k} day={day} rec={recordings[k]!} />
        ))}
      </ul>
      {kinds.every((k) => recordings[k]!.state === "gone") && (
        <p className="text-xs text-muted-foreground">
          Sri Darbar Sahib's recordings for this day aren't available.
        </p>
      )}
    </section>
  );
}

function TrackRow({ day, rec }: { day: Day; rec: Recording }) {
  const active = usePlayer((s) => s.track?.date === day.date && s.track.kind === rec.kind);
  const playing = usePlayer((s) => active && s.playing);
  const starting = usePlayer((s) => active && s.starting);
  const label = LABELS[rec.kind];
  const minutes = rec.audio.durationSec ? Math.round(rec.audio.durationSec / 60) : null;
  const available = playable(rec);
  const kept = useKathaPlace(day.date, rec.lastModified);
  const place = rec.kind === "katha" && available ? kept : null;
  const unavailable = rec.state === null ? "Checking…" : !available ? "Not available yet" : null;
  const length = place ? timeLeft(place) : minutes ? `${minutes} min` : null;
  const follow = rec.state === "timed" ? "follow along" : null;
  const detail = unavailable ?? [length, follow].filter(Boolean).join(" · ");
  const why =
    rec.state === "gone"
      ? `Sri Darbar Sahib hasn't put up the ${label.toLowerCase()} recording for this day`
      : undefined;

  return (
    <li className="min-w-0 flex-1 lg:flex-none">
      <button
        type="button"
        onClick={() => playRecording(day, rec)}
        disabled={!available}
        title={why}
        aria-label={`${playing ? "Pause" : "Play"} ${label}${detail ? `, ${detail}` : ""}`}
        className={cn(
          "relative flex w-full items-center gap-3 rounded-lg border bg-background p-2.5 text-left max-lg:gap-2 max-lg:rounded-full max-lg:p-1 max-lg:pr-3.5 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:bg-background",
          active && "border-primary/50",
        )}
      >
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-full lg:size-9",
            available ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
          )}
        >
          {starting ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : playing ? (
            <Pause className="size-4" />
          ) : (
            <Play className="size-4 translate-x-px" />
          )}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-sm font-semibold">{label}</span>
          {detail && (
            <span className="truncate text-xs text-muted-foreground">
              {/* A phone's pill has room for one of the two. */}
              {place && follow ? (
                <>
                  {length}
                  <span className="max-lg:hidden"> · {follow}</span>
                </>
              ) : (
                detail
              )}
            </span>
          )}
        </span>
        {place && (
          // Under the words, inside a phone pill's rounded ends.
          <span
            aria-hidden
            className="absolute right-5.5 bottom-px left-11 h-0.5 overflow-hidden rounded-full bg-secondary lg:right-3.5 lg:bottom-1.25 lg:left-14.5"
          >
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${(place.at / place.duration) * 100}%` }}
            />
          </span>
        )}
      </button>
    </li>
  );
}

/** The dark "Now playing" card in the side column. */
function Stage({ pageDate, onOpenNowPlaying }: { pageDate: string; onOpenNowPlaying: () => void }) {
  const track = usePlayer((s) => s.track);
  const verse = usePlayer((s) => (s.track ? litVerse(s, s.track.date) : null));
  const failed = usePlayer((s) => s.failed);
  const note = usePlayerNote();
  if (!track) return null;
  const { kind, day } = track;
  const line = verse !== null ? day.verses[verse] : null;
  const date = shortDate(day.date, false, true);

  return (
    // Phones have the mini player at the bottom instead.
    <div className="dark flex flex-col gap-2.5 rounded-xl bg-background p-3.5 text-foreground shadow-sm ring-1 ring-white/10 max-lg:hidden">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-[0.7rem] text-subtle-foreground">
          {failed ? (
            `${LABELS[kind]} · ${date}`
          ) : note ? (
            note.text
          ) : (
            <>
              Now playing · {LABELS[kind]}
              {/* Another day's recording says which day; this day's says where it is. */}
              {day.date !== pageDate
                ? ` · ${date}`
                : verse !== null &&
                  (kind === "recitation" ? ` · line ${verse + 1}` : " · explaining")}
            </>
          )}
        </p>
        {note && (
          <Button variant="secondary" size="xs" className="rounded-full" onClick={note.act}>
            {note.button}
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={onOpenNowPlaying}
          aria-label="Open Now Playing"
          className="text-subtle-foreground"
        >
          <Maximize2 />
        </Button>
      </div>
      {/* Always two lines tall, whatever is in it, so the card never grows and shrinks
          from line to line. */}
      <div className="flex h-[2.6rem] items-center">
        {failed ? (
          <p role="alert" className="text-sm font-semibold">
            {FAILED}
          </p>
        ) : line ? (
          <p
            lang="pa"
            className="line-clamp-2 font-gurmukhi text-[0.95rem] leading-[1.3rem] font-semibold text-verse"
          >
            {line.gurmukhi}
          </p>
        ) : (
          <p className="line-clamp-2 text-sm text-muted-foreground">Sri Darbar Sahib, {date}</p>
        )}
      </div>
      <SeekBar label={`${LABELS[kind]} position`} />
      <Transport kind={kind} size="sm" />
    </div>
  );
}

/** Back a line, play/pause, forward a line (recitation); ±15/30 s for Katha. */
export function Transport({ kind, size = "lg" }: { kind: TrackKind; size?: "sm" | "lg" }) {
  const playing = usePlayer((s) => s.playing);
  const starting = usePlayer((s) => s.starting);
  const hasStops = usePlayer((s) => Boolean(s.track?.lines?.length));
  const big = size === "lg";
  const iconBtn = big ? "icon-lg" : "icon-sm";
  const byLine = kind === "recitation" && hasStops;

  return (
    <div className={cn("flex items-center justify-center", big ? "gap-6" : "gap-3")}>
      {byLine ? (
        <Button
          variant="ghost"
          size={iconBtn}
          onClick={() => player.skip(-1)}
          aria-label="Previous line"
        >
          <SkipBack className={big ? "size-6" : undefined} />
        </Button>
      ) : (
        <Button
          variant="ghost"
          size={iconBtn}
          onClick={() => player.nudge(-15)}
          aria-label="Back 15 seconds"
        >
          <RotateCcw className={big ? "size-6" : undefined} />
        </Button>
      )}
      <Button
        size={big ? "icon-lg" : "icon"}
        onClick={() => player.toggle()}
        aria-label={playing ? "Pause" : "Play"}
        className={cn("rounded-full", big && "size-14 [&_svg:not([class*='size-'])]:size-6")}
      >
        {starting ? (
          <LoaderCircle className="animate-spin" />
        ) : playing ? (
          <Pause />
        ) : (
          <Play className="translate-x-px" />
        )}
      </Button>
      {byLine ? (
        <Button
          variant="ghost"
          size={iconBtn}
          onClick={() => player.skip(1)}
          aria-label="Next line"
        >
          <SkipForward className={big ? "size-6" : undefined} />
        </Button>
      ) : (
        <Button
          variant="ghost"
          size={iconBtn}
          onClick={() => player.nudge(30)}
          aria-label="Forward 30 seconds"
        >
          <RotateCw className={big ? "size-6" : undefined} />
        </Button>
      )}
    </div>
  );
}

/** Phones: a slim bar over the bottom edge while something is loaded. Tap to open Now Playing. */
export function MiniPlayer({ onOpenNowPlaying }: { onOpenNowPlaying: () => void }) {
  const track = usePlayer((s) => s.track);
  const playing = usePlayer((s) => s.playing);
  const starting = usePlayer((s) => s.starting);
  const failed = usePlayer((s) => s.failed);
  const progress = usePlayer((s) => (s.duration ? s.position / s.duration : 0));
  const verse = usePlayer((s) => (s.track ? litVerse(s, s.track.date) : null));
  const position = usePlayer((s) => Math.floor(s.position));
  if (!track) return null;
  // The track carries its own verses, so the line is right even on another day's page.
  const line = verse !== null ? track.verses[verse] : undefined;
  const date = shortDate(track.date, false, true);
  const label = (
    <>
      <span className="text-[0.7rem] text-subtle-foreground">
        {track.title} · {date}
        {!failed && ` · ${formatTime(position)}`}
      </span>
      {failed ? (
        <span role="alert" className="truncate text-sm font-semibold">
          {FAILED}
        </span>
      ) : (
        <span lang="pa" className="truncate font-gurmukhi text-sm font-semibold text-verse">
          {line ?? "Sri Darbar Sahib"}
        </span>
      )}
    </>
  );

  return (
    <div className="dark fixed inset-x-0 bottom-0 z-30 border-t bg-background text-foreground lg:hidden">
      <div className="h-0.5 bg-primary" style={{ width: `${progress * 100}%` }} />
      <div className="flex items-center gap-1 py-1.5 pr-1.5 pl-3 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onOpenNowPlaying}
          className="flex min-w-0 flex-1 flex-col text-left focus-visible:outline-none"
          aria-label={`Open Now Playing: ${track.title}, ${date}`}
        >
          {label}
        </button>
        {failed ? (
          <Button className="rounded-full px-4" onClick={() => player.play()}>
            Try again
          </Button>
        ) : (
          <>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => player.toggle()}
              aria-label={playing ? "Pause" : "Play"}
            >
              {starting ? (
                <LoaderCircle className="animate-spin" />
              ) : playing ? (
                <Pause />
              ) : (
                <Play />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => player.close()}
              aria-label="Stop and close player"
            >
              <X />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
