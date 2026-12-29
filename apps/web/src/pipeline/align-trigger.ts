/**
 * Starting the aligner. When the poll sees a recording of the day that has no timings yet,
 * it starts .github/workflows/align.yml for that date and kind through GitHub's
 * workflow_dispatch API. A marker, `timings/<date>/<kind>.requested`, is written only once
 * GitHub accepts, so a failed dispatch is tried again on the next poll.
 *
 * A run that leaves no timings is tried again an hour later, `MAX_TRIES` times in all. A new
 * file from SGPC or corrected text starts the count afresh: a recording can't be aligned to
 * another day's text, which BaniDB had for much of 2019 and on scattered days since, until
 * it corrected them in December 2026. When align.yml reports exactly that (mismatch.ts), it
 * isn't tried again at all until the text or the file changes.
 */
import type { Day } from "@dh/core";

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
/** Longer than any run takes (align.yml stops at 30 minutes). */
const RETRY_AFTER_MS = 60 * 60 * 1000;

/** What align.yml was last started for. */
interface Requested {
  lastModified: string;
  /** The day's verse ids: which text it was matched against. */
  text: string;
  tries: number;
  at: string;
}

export type Dispatch = (date: string, kind: Kind) => Promise<void>;

/** The kinds dispatched this run. */
export async function requestAlignments(
  day: Day,
  store: DayStore,
  dispatch: Dispatch,
  now: Date,
): Promise<Kind[]> {
  const started: Kind[] = [];
  const text = textOf(day);
  for (const kind of KINDS) {
    const audio = day.audio[kind];
    if (!audio?.lastModified || hasTimings(audio)) continue;
    // An upload is waiting to be merged (or is stale, and a new request is due below).
    const [requested, upload, mismatch] = await Promise.all([
      store.get(requestedKey(day.date, kind)),
      store.get(timingsKey(day.date, kind)),
      store.get(mismatchKey(day.date, kind)),
    ]);
    if (sameMismatch(mismatch, text, audio.lastModified)) continue;
    const last = parseRequested(requested);
    const same =
      last?.text === text && Date.parse(last.lastModified) === Date.parse(audio.lastModified);
    const tries = same ? last.tries : 0;
    if (same && (tries >= MAX_TRIES || now.getTime() - Date.parse(last.at) < RETRY_AFTER_MS))
      continue;
    if (upload && sameUpload(upload, audio.lastModified, text)) continue;
    await dispatch(day.date, kind);
    const marker: Requested = {
      lastModified: audio.lastModified,
      text,
      tries: tries + 1,
      at: now.toISOString(),
    };
    await store.put(requestedKey(day.date, kind), JSON.stringify(marker));
    started.push(kind);
  }
  return started;
}

/** Null for no marker, and for the older kind that held only lastModified: those get a new try. */
function parseRequested(raw: string | null): Requested | null {
  try {
    return raw ? (JSON.parse(raw) as Requested) : null;
  } catch {
    return null;
  }
}

/** An upload for this file and, when it says (`text`), this text: it only waits to be merged. */
function sameUpload(upload: string, lastModified: string, text: string): boolean {
  try {
    const parsed = JSON.parse(upload) as { lastModified?: string; text?: string };
    if (parsed.text !== undefined && parsed.text !== text) return false;
    return !!parsed.lastModified && Date.parse(parsed.lastModified) === Date.parse(lastModified);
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
