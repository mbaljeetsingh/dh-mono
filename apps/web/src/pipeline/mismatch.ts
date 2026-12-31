/**
 * When a recording doesn't match the day's text. The aligner then finds nothing to light:
 * the file at SGPC is of another Hukamnama than the one BaniDB gives for that date (BaniDB
 * had the wrong day's on hundreds of dates until December 2026). Aligning
 * again can't change that, so align.yml ends green and PUTs a report to
 * /api/timings/<date>/<kind>/mismatch, stored as `mismatch/<date>/<kind>.json`.
 * `requestAlignments` asks no more while the day's text and file are the ones reported; a
 * corrected text or a new upload of the file starts it again. The day itself is untouched:
 * it keeps its text and plays its audio, only without lit lines.
 */
import { sgpcAudioUrl } from "@dh/core";

import { isKind, type Kind, mismatchKey } from "./timings.ts";
import { bearerMatches, type TimingsBucket } from "./timings-upload.ts";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BODY = 32 * 1024;

export interface Mismatch {
  /** The file's Last-Modified when it was aligned. */
  lastModified: string;
  /** The day's verse ids, as `requestAlignments` writes them: the text it didn't match. */
  text: string;
  at: string;
}

export async function handleMismatchReport(
  request: Request,
  params: { date: string; kind: string },
  deps: { token: string | undefined; bucket: TimingsBucket; now?: Date },
): Promise<Response> {
  if (request.method !== "PUT") return new Response(null, { status: 405 });
  if (!deps.token) return Response.json({ error: "uploads are not configured" }, { status: 503 });
  if (!(await bearerMatches(request.headers.get("authorization"), deps.token)))
    return Response.json({ error: "unauthorized" }, { status: 401 });

  const { date, kind } = params;
  if (!DATE.test(date) || !isKind(kind))
    return Response.json({ error: "not found" }, { status: 404 });

  const body = await request.text();
  if (body.length > MAX_BODY) return Response.json({ error: "body too large" }, { status: 413 });
  let raw: { mismatch?: unknown; url?: unknown; lastModified?: unknown; text?: unknown };
  try {
    raw = JSON.parse(body) as typeof raw;
  } catch {
    return Response.json({ error: "body must be JSON" }, { status: 400 });
  }
  // Only the aligner's report: anything else sent here would stop aligning for the day.
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.mismatch !== true)
    return Response.json({ error: "body must be a mismatch report" }, { status: 422 });
  const problems: string[] = [];
  if (raw.url !== sgpcAudioUrl(date, kind))
    problems.push(`url is not SGPC's ${kind} file for ${date}`);
  if (typeof raw.lastModified !== "string" || Number.isNaN(Date.parse(raw.lastModified)))
    problems.push("lastModified must be a date");
  if (typeof raw.text !== "string" || !raw.text) problems.push("text must be the day's verse ids");
  if (problems.length) return Response.json({ error: "invalid", problems }, { status: 422 });

  const report: Mismatch = {
    lastModified: raw.lastModified as string,
    text: raw.text as string,
    at: (deps.now ?? new Date()).toISOString(),
  };
  await deps.bucket.put(mismatchKey(date, kind as Kind), JSON.stringify(report));
  return Response.json({ stored: mismatchKey(date, kind as Kind) }, { status: 201 });
}

/**
 * The report, when it is for this text and this file; otherwise null (ask again). Without
 * `lastModified` (SGPC won't tell our server which file it has), the text alone decides.
 */
export function sameMismatch(
  raw: string | null,
  text: string,
  lastModified: string | undefined,
): Mismatch | null {
  if (!raw) return null;
  try {
    const m = JSON.parse(raw) as Mismatch;
    const sameFile = !lastModified || Date.parse(m.lastModified) === Date.parse(lastModified);
    return m.text === text && sameFile ? m : null;
  } catch {
    return null;
  }
}
