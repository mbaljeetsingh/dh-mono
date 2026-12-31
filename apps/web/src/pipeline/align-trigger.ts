/**
 * Starting the aligner. When the poll sees a recording of the day that has no timings yet,
 * it starts .github/workflows/align.yml for that date and kind through GitHub's
 * workflow_dispatch API. A marker, `timings/<date>/<kind>.requested`, is written only once
 * GitHub accepts, so a failed dispatch is tried again on the next poll.
 *
 * When SGPC won't tell our server whether it has a file (from 30 Dec 2026 it refused it, and
 * new days had no lit lines, share images or posts), the workflow is started all the same:
 * SGPC still answers GitHub, so it looks for itself, and waits for today's.
 *
 * A run that leaves no timings is tried again an hour later, `MAX_TRIES` times in all. A new
 * file from SGPC or corrected text starts the count afresh: a recording can't be aligned to
 * another day's text, which BaniDB had for much of 2019 and on scattered days since, until
 * it corrected them in December 2026. When align.yml reports exactly that (mismatch.ts), it
 * isn't tried again at all until the text or the file changes; but today's is looked for
 * again each hour while SGPC won't say which file it has, since it may have replaced it.
 */
import { amritsarDate, type Day } from "@dh/core";

import type { DayStore } from "../poll-hukamnama.ts";
import { sameMismatch } from "./mismatch.ts";
import {
  hasTimings,
  KINDS,
  type Kind,
  mismatchKey,
  requestedKey,
  textOf,
  timingsKey,
} from "./timings.ts";

const MAX_TRIES = 3;
/** Longer than a run takes: at most 48 minutes waiting for today's file, then about 5. */
const RETRY_AFTER_MS = 60 * 60 * 1000;
/**
 * Today's Katha is looked for from this time in Amritsar. SGPC put it up between 08:52 and
 * 11:13 on every day looked at of the year to Dec 2026.
 */
const KATHA_FROM_IST = "08:45";

/** What align.yml was last started for. */
interface Requested {
  /** Absent when SGPC wouldn't tell our server which file it has, or whether it has one. */
  lastModified?: string;
  /** The day's verse ids: which text it was matched against. */
  text: string;
  tries: number;
  at: string;
}

export type Dispatch = (date: string, kind: Kind) => Promise<void>;

/** The kinds dispatched this run. `unanswered`: those SGPC wouldn't tell our server about. */
export async function requestAlignments(
  day: Day,
  store: DayStore,
  dispatch: Dispatch,
  now: Date,
  unanswered: readonly Kind[] = [],
): Promise<Kind[]> {
  const started: Kind[] = [];
  const text = textOf(day);
  for (const kind of KINDS) {
    const audio = day.audio[kind];
    const look = unanswered.includes(kind);
    if (look ? tooEarly(day.date, kind, now) : !audio?.lastModified || hasTimings(audio)) continue;
    const lastModified = audio?.lastModified;
    // An upload is waiting to be merged (or is stale, and a new request is due below).
    const [requested, upload, mismatch] = await Promise.all([
      store.get(requestedKey(day.date, kind)),
      store.get(timingsKey(day.date, kind)),
      store.get(mismatchKey(day.date, kind)),
    ]);
    const lookToday = look && amritsarDate(now) === day.date;
    if (!lookToday && sameMismatch(mismatch, text, lastModified)) continue;
    const last = parseRequested(requested);
    const same = last?.text === text && sameFile(last.lastModified, lastModified);
    const tries = same ? last.tries : 0;
    if (same && (tries >= MAX_TRIES || now.getTime() - Date.parse(last.at) < RETRY_AFTER_MS))
      continue;
    if (upload && sameUpload(upload, lastModified, text)) continue;
    await dispatch(day.date, kind);
    const marker: Requested = {
      lastModified,
      text,
      // Today's file may only be late (up to hours, some days), so looking for it isn't counted.
      tries: lookToday ? 0 : tries + 1,
      at: now.toISOString(),
    };
    await store.put(requestedKey(day.date, kind), JSON.stringify(marker));
    started.push(kind);
  }
  return started;
}

/**
 * Whether a past day's recording that SGPC won't tell our server about won't be looked for
 * again: tried `MAX_TRIES` times, or the file found was of another text.
 */
export async function lookedEnough(day: Day, kind: Kind, store: DayStore): Promise<boolean> {
  const text = textOf(day);
  if (sameMismatch(await store.get(mismatchKey(day.date, kind)), text, undefined)) return true;
  const last = parseRequested(await store.get(requestedKey(day.date, kind)));
  return last?.text === text && !last.lastModified && last.tries >= MAX_TRIES;
}

const tooEarly = (date: string, kind: Kind, now: Date) =>
  kind === "katha" && now.getTime() < Date.parse(`${date}T${KATHA_FROM_IST}:00+05:30`);

/** The same upload of a recording, or neither known. */
const sameFile = (a: string | undefined, b: string | undefined) =>
  a === b || (!!a && !!b && Date.parse(a) === Date.parse(b));

/** Null for no marker, and for the older kind that held only lastModified: those get a new try. */
function parseRequested(raw: string | null): Requested | null {
  try {
    return raw ? (JSON.parse(raw) as Requested) : null;
  } catch {
    return null;
  }
}

/** An upload for this file and, when it says (`text`), this text: it only waits to be merged. */
function sameUpload(upload: string, lastModified: string | undefined, text: string): boolean {
  try {
    const parsed = JSON.parse(upload) as { lastModified?: string; text?: string };
    if (parsed.text !== undefined && parsed.text !== text) return false;
    return !!parsed.lastModified && sameFile(parsed.lastModified, lastModified);
  } catch {
    return false;
  }
}

export const ALIGN_WORKFLOW = "align.yml";

/** workflow_dispatch for align.yml on the default branch. Needs a token with Actions: write. */
export function githubDispatch(opts: {
  fetch: typeof globalThis.fetch;
  token: string;
  repository: string;
  ref?: string;
}): Dispatch {
  return async (date, kind) => {
    const url = `https://api.github.com/repos/${opts.repository}/actions/workflows/${ALIGN_WORKFLOW}/dispatches`;
    // Called bare, not as opts.fetch(...): on Workers, fetch run as a method of another
    // object throws "Illegal invocation", which stopped every align dispatch on first deploy.
    const { fetch } = opts;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${opts.token}`,
        "x-github-api-version": "2022-11-28",
        "user-agent": "daily-hukamnama-poll",
        "content-type": "application/json",
      },
      body: JSON.stringify({ ref: opts.ref ?? "main", inputs: { date, kind } }),
    });
    if (!res.ok)
      throw new Error(
        `GitHub answered ${res.status} to align ${date} ${kind}: ${await res.text()}`,
      );
  };
}

/** The dispatcher when both GitHub values are set, else undefined (the aligner is off). */
export function githubDispatchFrom(opts: {
  fetch: typeof globalThis.fetch;
  token: string | undefined;
  repository: string | undefined;
}): Dispatch | undefined {
  return opts.token && opts.repository
    ? githubDispatch({ fetch: opts.fetch, token: opts.token, repository: opts.repository })
    : undefined;
}
