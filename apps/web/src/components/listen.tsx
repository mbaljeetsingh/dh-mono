import type { Day } from "@dh/core";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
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
import { getPlayerState, litVerse, player, type TrackKind, usePlayer } from "@/lib/player";
import { shortDate } from "@/lib/shabad";
import { formatTime } from "@/lib/timeline";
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
  const trackHere = usePlayer((s) => s.track?.date === day.date);

  return (
    <section aria-labelledby="listen-heading" className="flex flex-col gap-3">
      <h2
        id="listen-heading"
        className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase"
      >
        Listen
      </h2>
      {trackHere && <Stage day={day} onOpenNowPlaying={onOpenNowPlaying} />}
      <PlayingElsewhere date={day.date} />
      {/* Both recordings always show; one that isn't up (yet) is disabled and says why. */}
      <ul className="flex flex-col gap-2">
        {kinds.map((k) => (
          <TrackRow key={k} day={day} rec={recordings[k]!} />
        ))}
      </ul>
      {kinds.every((k) => recordings[k]!.state === "gone") && (
        <p className="text-xs text-muted-foreground">
          Darbar Sahib's recordings for this day aren't available. Today's are usually up by about 6
          AM in Amritsar, and the Katha a few hours later.
        </p>
      )}
    </section>
  );
}

/**
 * Something from another day is playing (the reader moved on while it played): say which
 * day's Hukamnama or Katha it is, with the line being read, play/pause, and the way back.
 */
function PlayingElsewhere({ date }: { date: string }) {
  const track = usePlayer((s) => (s.track && s.track.date !== date ? s.track : null));
  const playing = usePlayer((s) => s.playing);
  const verse = usePlayer((s) => (s.track ? litVerse(s, s.track.date) : null));
  if (!track) return null;
  const line = verse !== null ? track.verses[verse] : undefined;
  return (
    <div className="dark flex items-center gap-2 rounded-lg bg-background p-2.5 text-foreground">
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => player.toggle()}
        aria-label={playing ? "Pause" : "Play"}
      >
        {playing ? <Pause /> : <Play />}
      </Button>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-[0.7rem] text-subtle-foreground">
          Playing · {track.title} · {shortDate(track.date, false, true)}
        </span>
        <span lang="pa" className="truncate font-gurmukhi text-sm font-semibold text-verse">
          {line ?? "Sri Darbar Sahib"}
        </span>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Go to ${shortDate(track.date, false, true)}`}
        title={`Go to ${shortDate(track.date, false, true)}`}
        render={<Link to="/$date" params={{ date: track.date }} />}
        nativeButton={false}
      >
        <ArrowUpRight />
      </Button>
    </div>
  );
}

function TrackRow({ day, rec }: { day: Day; rec: Recording }) {
  const active = usePlayer((s) => s.track?.date === day.date && s.track.kind === rec.kind);
  const playing = usePlayer((s) => active && s.playing);
  const starting = usePlayer((s) => active && s.starting);
  const label = LABELS[rec.kind];
  const minutes = rec.audio.durationSec ? Math.round(rec.audio.durationSec / 60) : null;
  const available = playable(rec);
  const unavailable = rec.state === null ? "Checking…" : !available ? "Not available yet" : null;
  const detail =
    unavailable ??
    [minutes ? `${minutes} min` : null, rec.state === "timed" ? "follow along" : null]
      .filter(Boolean)
      .join(" · ");
  const why =
    rec.state === "gone"
      ? `Darbar Sahib hasn't put up the ${label.toLowerCase()} recording for this day`
      : undefined;

  return (
    <li>
      <button
        type="button"
        onClick={() => playRecording(day, rec)}
        disabled={!available}
        title={why}
        aria-label={`${playing ? "Pause" : "Play"} ${label}${detail ? `, ${detail}` : ""}`}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg border bg-background p-2.5 text-left transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:bg-background",
          active && "border-primary/50",
        )}
      >
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full",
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
          {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
        </span>
      </button>
    </li>
  );
}

/** The dark "Now playing" card in the side column. */
function Stage({ day, onOpenNowPlaying }: { day: Day; onOpenNowPlaying: () => void }) {
  const kind = usePlayer((s) => s.track?.kind);
  const verse = usePlayer((s) => litVerse(s, day.date));
  const failed = usePlayer((s) => s.failed);
  if (!kind) return null;
  const line = verse !== null ? day.verses[verse] : null;

  return (
    <div className="dark flex flex-col gap-2.5 rounded-xl bg-background p-3.5 text-foreground shadow-sm ring-1 ring-white/10">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.7rem] text-subtle-foreground">
          Now playing · {LABELS[kind]}
          {verse !== null && (kind === "recitation" ? ` · line ${verse + 1}` : " · explaining")}
        </p>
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
        {line ? (
          <p
            lang="pa"
            className="line-clamp-2 font-gurmukhi text-[0.95rem] leading-[1.3rem] font-semibold text-verse"
          >
            {line.gurmukhi}
          </p>
        ) : (
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {failed ? "The recording couldn't be loaded." : `Sri Darbar Sahib, ${day.date}`}
          </p>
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
export function MiniPlayer({ day, onOpenNowPlaying }: { day: Day; onOpenNowPlaying: () => void }) {
  const track = usePlayer((s) => s.track);
  const playing = usePlayer((s) => s.playing);
  const starting = usePlayer((s) => s.starting);
  const progress = usePlayer((s) => (s.duration ? s.position / s.duration : 0));
  const verse = usePlayer((s) => (s.track ? litVerse(s, s.track.date) : null));
  const position = usePlayer((s) => Math.floor(s.position));
  if (!track) return null;
  // The track carries its own verses, so the line is right even on another day's page.
  const line = verse !== null ? track.verses[verse] : undefined;
  const here = track.date === day.date;
  const label = (
    <>
      <span className="text-[0.7rem] text-subtle-foreground">
        {track.title} · {shortDate(track.date, false, true)} · {formatTime(position)}
      </span>
      <span lang="pa" className="truncate font-gurmukhi text-sm font-semibold text-verse">
        {line ?? "Sri Darbar Sahib"}
      </span>
    </>
  );

  return (
    <div className="dark fixed inset-x-0 bottom-0 z-30 border-t bg-background text-foreground lg:hidden">
      <div className="h-0.5 bg-primary" style={{ width: `${progress * 100}%` }} />
      <div className="flex items-center gap-1 py-1.5 pr-1.5 pl-3 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        {/* On its own day it opens Now Playing; from another day's page it goes back there. */}
        {here ? (
          <button
            type="button"
            onClick={onOpenNowPlaying}
            className="flex min-w-0 flex-1 flex-col text-left focus-visible:outline-none"
            aria-label={`Open Now Playing: ${track.title}, ${shortDate(track.date, false, true)}`}
          >
            {label}
          </button>
        ) : (
          <Link
            to="/$date"
            params={{ date: track.date }}
            className="flex min-w-0 flex-1 flex-col text-left focus-visible:outline-none"
            aria-label={`Go to ${track.title}, ${shortDate(track.date, false, true)}`}
          >
            {label}
          </Link>
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => player.toggle()}
          aria-label={playing ? "Pause" : "Play"}
        >
          {starting ? <LoaderCircle className="animate-spin" /> : playing ? <Pause /> : <Play />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => player.close()}
          aria-label="Stop and close player"
        >
          <X />
        </Button>
      </div>
    </div>
  );
}
