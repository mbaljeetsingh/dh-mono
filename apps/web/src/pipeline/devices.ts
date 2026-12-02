/**
 * The device API behind src/routes/api/devices.ts. No accounts: a phone registers its
 * Expo push token with its alert preferences (PUT) and can take it back (DELETE). The
 * token is the only handle, and only that phone knows it.
 *
 * Abuse limits, since anyone can call this: a strict schema, a 2 KB body, and a fixed
 * window of `LIMIT` writes per hour per client IP (hashed, never stored raw).
 */
import { db, eq, sql } from "void/db";
import { z } from "zod";

import { devices, rateLimits } from "../../db/schema.ts";
import { isTimeZone, parseAlertTime } from "./alerts.ts";

const MAX_BODY = 2048;
const LIMIT = 30;
const WINDOW_SEC = 3600;

/** Expo's token format; FCM/APNs raw tokens are not accepted, since Expo sends every push. */
const Token = z
  .string()
  .regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,128}\]$/, "not an Expo push token");

export const RegisterDevice = z
  .strictObject({
    token: Token,
    platform: z.enum(["ios", "android"]),
    timeZone: z.string().max(64).refine(isTimeZone, "unknown time zone"),
    alertMode: z.enum(["published", "at_time"]),
    alertTime: z
      .string()
      .refine((t) => parseAlertTime(t) !== null, "HH:MM, 24-hour")
      .nullish(),
    kathaReady: z.boolean().default(true),
    calendarDays: z.boolean().default(true),
  })
  .refine((d) => d.alertMode !== "at_time" || d.alertTime, {
    message: "alertTime is required for at_time",
    path: ["alertTime"],
  });
export type RegisterDevice = z.infer<typeof RegisterDevice>;

export const UnregisterDevice = z.strictObject({ token: Token });

const json = (status: number, body?: unknown) =>
  body === undefined ? new Response(null, { status }) : Response.json(body, { status });

/** Reads and parses a small JSON body, or answers why not. */
export async function readBody<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<{ data: T } | { error: Response }> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return { error: json(413, { error: "body too large" }) };
  const text = await request.text();
  if (text.length > MAX_BODY) return { error: json(413, { error: "body too large" }) };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: json(400, { error: "body must be JSON" }) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success)
    return {
      error: json(400, { error: "invalid", issues: z.flattenError(parsed.error).fieldErrors }),
    };
  return { data: parsed.data };
}

export async function handleDevices(request: Request): Promise<Response> {
  if (request.method !== "PUT" && request.method !== "DELETE") return json(405);
  if (!(await allow(request))) return json(429, { error: "too many requests" });

  if (request.method === "DELETE") {
    const body = await readBody(request, UnregisterDevice);
    if ("error" in body) return body.error;
    await db.delete(devices).where(eq(devices.token, body.data.token));
    return json(204);
  }

  const body = await readBody(request, RegisterDevice);
  if ("error" in body) return body.error;
  const d = body.data;
  const values = {
    token: d.token,
    platform: d.platform,
    timeZone: d.timeZone,
    alertMode: d.alertMode,
    alertTime: d.alertMode === "at_time" ? (d.alertTime ?? null) : null,
    kathaReady: d.kathaReady,
    calendarDays: d.calendarDays,
  };
  await db
    .insert(devices)
    .values(values)
    .onConflictDoUpdate({
      target: devices.token,
      set: { ...values, updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))` },
    });
  return json(204);
}

/** One more request from this client this hour, if it is under the limit. */
async function allow(request: Request, now = Date.now()): Promise<boolean> {
  const ip = request.headers.get("cf-connecting-ip") ?? "local";
  const key = `devices:${await hash(ip)}`;
  const windowStart = Math.floor(now / 1000 / WINDOW_SEC) * WINDOW_SEC;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.windowStart} = ${windowStart} THEN ${rateLimits.count} + 1 ELSE 1 END`,
        windowStart,
      },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? 1) <= LIMIT;
}

/** Counters from finished windows; the 15-minute alerts cron clears them. */
export async function clearOldRateLimits(now = Date.now()): Promise<void> {
  const current = Math.floor(now / 1000 / WINDOW_SEC) * WINDOW_SEC;
  await db.delete(rateLimits).where(sql`${rateLimits.windowStart} < ${current}`);
}

async function hash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest).slice(0, 12)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
