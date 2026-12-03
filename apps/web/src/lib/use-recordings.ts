/**
 * The day's recordings as this browser can use them: playable or not, timed or not, and
 * the URL to play. Checked after hydration, since the page itself may be cached or
 * prerendered from another day.
 */
import { type Audio, type Day, recordingFor } from "@dh/core";
import { useEffect, useState } from "react";

import { checkRecordings } from "@/days";
import type { TrackKind, Track } from "@/lib/player";
import { recordingState, type RecordingState } from "@/lib/recording";

export type Recording = {
  kind: TrackKind;
  audio: Audio;
  /** null while the check is running. */
  state: RecordingState | null;
  url: string;
};

export type Recordings = Partial<Record<TrackKind, Recording>>;

const KINDS: TrackKind[] = ["recitation", "katha"];

/**
 * Development only: when SGPC has moved on, a local copy of the day's file kept in
 * `apps/web/.dev-audio/<kind>-<date>.mp3` (served by the dev server, never deployed) is
 * played instead, if its own Last-Modified is the one the timings were made from. The
 * gate is the same; only the file is a copy.
 */
async function devCopy(date: string, kind: TrackKind, audio: Audio): Promise<string | null> {
  if (!import.meta.env.DEV) return null;
  const url = `/dev-audio/${kind}-${date}.mp3`;
  try {
    const res = await fetch(url, { method: "HEAD" });
    const lm = res.ok ? res.headers.get("last-modified") : null;
    return lm && recordingState(audio, lm) === "timed" ? url : null;
  } catch {
    return null;
  }
}

/**
 * A reader opened a past day whose recordings have no timings yet: ask for them. The
 * archive aligns it within minutes, for every later reader too. Fire and forget.
 */
function askForTimings(date: string): void {
  void fetch(`/api/days/${date}/prepare`, { method: "POST" }).catch(() => {});
}

export function useRecordings(day: Day): Recordings {
  const initial = (): Recordings => {
    const out: Recordings = {};
    for (const kind of KINDS) {
      const audio = recordingFor(day, kind);
      out[kind] = { kind, audio, state: null, url: audio.url };
    }
    return out;
  };
  const [recordings, setRecordings] = useState(initial);

  useEffect(() => {
    let live = true;
    setRecordings(initial());
    void (async () => {
      const check = await checkRecordings({ data: day.date }).catch(() => null);
      const out: Recordings = {};
      for (const kind of KINDS) {
        const audio = recordingFor(day, kind);
        let state = recordingState(audio, check?.[kind] ?? null);
        let url = audio.url;
        if (state !== "timed") {
          const copy = await devCopy(day.date, kind, audio);
          if (copy) [state, url] = ["timed", copy];
        }
        out[kind] = { kind, audio, state, url };
      }
      if (check && day.date < check.today && Object.values(out).some((r) => r?.state === "untimed"))
        askForTimings(day.date);
      if (live) setRecordings(out);
    })();
    return () => {
      live = false;
    };
    // `initial` only matters for a new day.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [day.date]);

  return recordings;
}

/** The player's track for a recording. Timings ride along only when they're trusted. */
export function trackFor(day: Day, rec: Recording): Track {
  const timed = rec.state === "timed";
  return {
    date: day.date,
    kind: rec.kind,
    url: rec.url,
    title: rec.kind === "recitation" ? "Hukamnama" : "Katha",
    lines: timed ? rec.audio.lines : undefined,
    chapters: timed ? rec.audio.chapters : undefined,
    verses: day.verses.map((v) => v.gurmukhi),
  };
}

export function playable(rec: Recording | undefined): rec is Recording {
  return rec?.state === "timed" || rec?.state === "untimed";
}
