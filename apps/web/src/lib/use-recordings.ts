/**
 * The day's recordings as this browser can use them: playable or not, timed or not, and
 * the URL to play. Checked after hydration, since the page itself may be cached or
 * prerendered from another day.
 */
import {
  type Audio,
  type Day,
  READ_ALONG_WATCH_EVERY_MS,
  READ_ALONG_WATCH_FOR_MS,
  recordingFor,
} from "@dh/core";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { checkRecordings } from "@/days";
import { getPlayerState, player, type TrackKind, type Track } from "@/lib/player";
import { checkedFile, recordingState, type RecordingState } from "@/lib/recording";

export type Recording = {
  kind: TrackKind;
  audio: Audio;
  /** null while the check is running. */
  state: RecordingState | null;
  url: string;
  /**
   * The file's Last-Modified now, or as the day was stored when it's "unchecked"; null when
   * neither is known, or without a file.
   */
  lastModified: string | null;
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
 * aligner usually starts at once (the archive's next run otherwise), for every later
 * reader too.
 */
async function askForTimings(date: string): Promise<void> {
  await fetch(`/api/days/${date}/prepare`, { method: "POST" }).catch(() => {});
}

/** How often, and for how long, an open page checks whether its read-along has arrived. */
const WATCH_EVERY_MS = READ_ALONG_WATCH_EVERY_MS;
const WATCH_FOR_MS = READ_ALONG_WATCH_FOR_MS;

/**
 * Resolves once the day on the server carries timings for a recording that had none, so
 * the page can reload its day and light the lines without the reader reloading. Gives up
 * after WATCH_FOR_MS. `no-store`: the JSON is cached for other readers.
 */
async function timingsArrived(
  date: string,
  kinds: TrackKind[],
  signal: AbortSignal,
): Promise<boolean> {
  const until = Date.now() + WATCH_FOR_MS;
  while (Date.now() < until && !signal.aborted) {
    await new Promise((r) => setTimeout(r, WATCH_EVERY_MS));
    if (signal.aborted) return false;
    const day = await fetch(`/api/days/${date}`, { cache: "no-store", signal })
      .then((r) => (r.ok ? (r.json() as Promise<Day>) : null))
      .catch(() => null);
    if (day && kinds.some((k) => day.audio[k]?.lines?.length || day.audio[k]?.chapters?.length))
      return true;
  }
  return false;
}

export function useRecordings(day: Day): Recordings {
  const initial = (): Recordings => {
    const out: Recordings = {};
    for (const kind of KINDS) {
      const audio = recordingFor(day, kind);
      out[kind] = { kind, audio, state: null, url: audio.url, lastModified: null };
    }
    return out;
  };
  // A check counts only for the day and timings it was made for. This page stays mounted from
  // one day to the next, and Back to a shared line cued the other day's recording here.
  const key = `${day.date}|${timingsSignature(day)}`;
  const [checked, setChecked] = useState<{ key: string; recordings: Recordings }>();
  const router = useRouter();

  useEffect(() => {
    let live = true;
    const watch = new AbortController();
    void (async () => {
      const check = await checkRecordings({ data: day.date }).catch(() => null);
      const out: Recordings = {};
      for (const kind of KINDS) {
        const audio = recordingFor(day, kind);
        // A check that failed says nothing about the file, so it's undefined, not null.
        let lastModified = checkedFile(day.date, kind, check?.[kind]);
        let state = recordingState(audio, lastModified);
        let url = audio.url;
        if (state !== "timed") {
          const copy = await devCopy(day.date, kind, audio);
          if (copy) [state, url, lastModified] = ["timed", copy, audio.lastModified];
        }
        // Unchecked, the file the day was stored with stands in, so a Katha's place is kept:
        // if SGPC has another by the next check, the place goes, as it should.
        if (state === "unchecked") lastModified = audio.lastModified;
        out[kind] = { kind, audio, state, url, lastModified: lastModified ?? null };
      }
      if (live) setChecked({ key, recordings: out });
      // Already playing this day: hand the player the timings it may have just gained.
      const playing = getPlayerState().track;
      const rec = playing?.date === day.date ? out[playing.kind] : undefined;
      if (live && followable(rec) && !playing?.lines && !playing?.chapters)
        player.open(trackFor(day, rec), { play: false });
      // Without timings because nothing has been made for this file yet (not because SGPC put
      // a file up again, which a new alignment also fixes): ask, then watch for it.
      const waiting = KINDS.filter((k) => {
        const { state, audio } = out[k]!;
        if (audio.lines || audio.chapters) return false;
        // The aligner is started only for a file the day was stored with.
        return state === "untimed" || (state === "unchecked" && !!audio.lastModified);
      });
      const untimed = KINDS.some((k) => out[k]?.state === "untimed");
      if (check && (untimed || waiting.length)) {
        // Today's are started by the poll the moment SGPC has the file; a past day's, here.
        if (day.date < check.today) await askForTimings(day.date);
        // Today's too: opened from the alert, its read-along follows by some minutes.
        if (waiting.length && (await timingsArrived(day.date, waiting, watch.signal)))
          await router.invalidate();
      }
    })();
    return () => {
      live = false;
      watch.abort();
    };
    // Checked again only for a new day, or the same day once its timings arrive.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return checked?.key === key ? checked.recordings : initial();
}

/** Changes when a recording of the day gains (or changes) timings. */
function timingsSignature(day: Day): string {
  return KINDS.map((k) => {
    const a = day.audio[k];
    return `${a?.lastModified ?? ""}:${a?.lines?.length ?? 0}:${a?.chapters?.length ?? 0}`;
  }).join("|");
}

/** The player's track for a recording. Timings ride along only when they're trusted, or to prove. */
export function trackFor(day: Day, rec: Recording): Track {
  const timed = rec.state === "timed";
  return {
    date: day.date,
    day,
    kind: rec.kind,
    url: rec.url,
    lastModified: rec.lastModified,
    title: rec.kind === "recitation" ? "Hukamnama" : "Katha",
    lines: timed ? rec.audio.lines : undefined,
    chapters: timed ? rec.audio.chapters : undefined,
    unproven: rec.state === "unchecked" ? rec.audio : undefined,
    verses: day.verses.map((v) => v.gurmukhi),
  };
}

export function playable(rec: Recording | undefined): rec is Recording {
  return rec?.state === "timed" || rec?.state === "untimed" || rec?.state === "unchecked";
}

/**
 * Whether to offer its lines. Unchecked, the timings are nearly always still the file's: of over
 * 300 recordings asked about on 31 Dec 2026, SGPC had replaced none since they were timed. The
 * player goes by the length before it lights one (`Track.unproven`).
 */
export function followable(rec: Recording | undefined): rec is Recording {
  if (rec?.state === "unchecked") return !!(rec.audio.lines || rec.audio.chapters);
  return rec?.state === "timed";
}
