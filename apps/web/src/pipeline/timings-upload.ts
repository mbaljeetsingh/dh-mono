/**
 * PUT /api/timings/<date>/<kind>: where align.yml leaves its output. Stores it as
 * `timings/<date>/<kind>.json`, plus a `pending/merge/<date>` marker so the archive folds
 * it into a past day (today's day is the poll's, which merges it on its next run). Never
 * writes a day itself (see timings.ts): `merge`, when given, is the archive's
 * `mergePastDay`, run now so a reader waiting on a past day sees its lines light sooner. Authenticated with ALIGNER_TOKEN; with no token configured it refuses.
 */
import { markPending } from "./archive.ts";
import { isKind, mismatchKey, timingsKey, timingsProblems } from "./timings.ts";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BODY = 512 * 1024;

export interface TimingsBucket {
  get(key: string): Promise<string | null>;
  put(key: string, json: string): Promise<void>;
  delete?(key: string): Promise<void>;
}

export async function handleTimingsUpload(
  request: Request,
  params: { date: string; kind: string },
  deps: {
    token: string | undefined;
    bucket: TimingsBucket;
    now?: Date;
    merge?: (date: string) => Promise<unknown>;
  },
): Promise<Response> {
  if (request.method !== "PUT") return new Response(null, { status: 405 });
  if (!deps.token) return Response.json({ error: "uploads are not configured" }, { status: 503 });
  if (!(await bearerMatches(request.headers.get("authorization"), deps.token)))
    return Response.json({ error: "unauthorized" }, { status: 401 });

  const { date, kind } = params;
  if (!DATE.test(date) || !isKind(kind))
    return Response.json({ error: "not found" }, { status: 404 });

  const text = await request.text();
  if (text.length > MAX_BODY) return Response.json({ error: "body too large" }, { status: 413 });
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return Response.json({ error: "body must be JSON" }, { status: 400 });
  }
  const problems = timingsProblems(date, kind, raw);
  if (problems.length) return Response.json({ error: "invalid", problems }, { status: 422 });

  await deps.bucket.put(timingsKey(date, kind), JSON.stringify(raw));
  // It matched after all (the text was corrected): off the list of mismatches. Only for the
  // same file: an upload for an earlier copy of it says nothing about the one reported.
  const report = await deps.bucket.get(mismatchKey(date, kind));
  const uploaded = (raw as { lastModified?: string }).lastModified;
  if (report && uploaded && sameFileAs(report, uploaded))
    await deps.bucket.delete?.(mismatchKey(date, kind));
  await markPending(deps.bucket, "merge", date, deps.now ?? new Date());
  // Best effort: the marker above makes the archive merge it anyway.
  await deps.merge?.(date).catch((error) => console.log(`upload: merge ${date} later: ${error}`));
  return Response.json({ stored: timingsKey(date, kind) }, { status: 201 });
}

function sameFileAs(report: string, lastModified: string): boolean {
  try {
    const reported = (JSON.parse(report) as { lastModified?: string }).lastModified;
    return !!reported && Date.parse(reported) === Date.parse(lastModified);
  } catch {
    return false;
  }
}

/** Compares digests, so the time taken says nothing about how much of the token matched. */
export async function bearerMatches(header: string | null, token: string): Promise<boolean> {
  const given = header?.startsWith("Bearer ") ? header.slice(7) : "";
  const digest = async (s: string) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(given), digest(token)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0 && given.length > 0;
}
