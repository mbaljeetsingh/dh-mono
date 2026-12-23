/**
 * One big line at a time, the one before and after dimmed (blueprint screen 6).
 *
 * Neighbours come from the timing entries, not verse order: after the second
 * reading of verse 4 comes the Rahao, as the reader reads it. Between lines
 * the line just read stays up and lit (@dh/core's heldVerseAt, as on the web).
 */
import { timingIndexAt, type Day } from "@dh/core";

import { usePlayer } from "@/audio/player";

import { Stage } from "./stage";

export function LineStage({ day }: { day: Day }) {
  const lines = usePlayer((s) => s.track?.audio.lines) ?? [];
  const entry = usePlayer((s) =>
    s.track?.audio.lines ? timingIndexAt(s.track.audio.lines, s.position) : -1,
  );
  const lit = usePlayer((s) => s.verse !== null);

  // Until the reading starts, its first line waits here, not yet lit.
  const i = Math.max(entry, 0);
  return (
    <Stage
      day={day}
      verse={lines[i]?.verse ?? 0}
      lit={lit}
      before={lines[i - 1]}
      after={lines[i + 1]}
    />
  );
}
