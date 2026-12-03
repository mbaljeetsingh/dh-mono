/**
 * Starting the aligner. When the poll sees a recording of the day that has no timings yet,
 * it starts .github/workflows/align.yml for that date and kind through GitHub's
 * workflow_dispatch API. A marker, `timings/<date>/<kind>.requested` holding the file's
 * lastModified, is written only once GitHub accepts, so a failed dispatch is tried again on
 * the next poll, and a file SGPC replaces is aligned again, but each file only once.
 */
import type { Day } from "@dh/core";

import type { DayStore } from "../poll-hukamnama.ts";
import { hasTimings, KINDS, type Kind, requestedKey, timingsKey } from "./timings.ts";

export type Dispatch = (date: string, kind: Kind) => Promise<void>;

/** The kinds dispatched this run. */
export async function requestAlignments(
  day: Day,
  store: DayStore,
  dispatch: Dispatch,
): Promise<Kind[]> {
  const started: Kind[] = [];
  for (const kind of KINDS) {
    const audio = day.audio[kind];
    if (!audio?.lastModified || hasTimings(audio)) continue;
    // An upload is waiting to be merged (or is stale, and a new request is due below).
    const [requested, upload] = await Promise.all([
      store.get(requestedKey(day.date, kind)),
      store.get(timingsKey(day.date, kind)),
    ]);
    if (requested && Date.parse(requested) === Date.parse(audio.lastModified)) continue;
    if (upload && sameFile(upload, audio.lastModified)) continue;
    await dispatch(day.date, kind);
    await store.put(requestedKey(day.date, kind), audio.lastModified);
    started.push(kind);
  }
  return started;
}

function sameFile(upload: string, lastModified: string): boolean {
  try {
    const parsed = JSON.parse(upload) as { lastModified?: string };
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
