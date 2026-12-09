/**
 * Devices in D1, for the producers and the push consumer. Kept apart from the pure logic
 * (alerts.ts, push.ts) so those test without a database.
 */
import { and, db, eq, inArray, isNull, ne, or } from "void/db";

import { devices } from "../../db/schema.ts";
import type { AlertDevice, AlertKind } from "./alerts.ts";
import type { Claimed, DeviceStore } from "./push.ts";

const lastColumn = (alert: AlertKind) =>
  alert === "hukamnama" ? devices.lastHukamnamaDate : devices.lastKathaDate;

const setLast = (alert: AlertKind, date: string | null) =>
  alert === "hukamnama" ? { lastHukamnamaDate: date } : { lastKathaDate: date };

/** Not yet told about `date` for this alert. */
const notYet = (alert: AlertKind, date: string) =>
  or(isNull(lastColumn(alert)), ne(lastColumn(alert), date));

/** D1 caps bound parameters per statement at 100; batches are at most 100 ids plus a date. */
const ID_CHUNK = 90;
const chunks = <T>(items: readonly T[]) =>
  Array.from({ length: Math.ceil(items.length / ID_CHUNK) }, (_, i) =>
    items.slice(i * ID_CHUNK, (i + 1) * ID_CHUNK),
  );

export const d1Devices: DeviceStore = {
  async claim(ids, alert, date) {
    const out: Claimed[] = [];
    try {
      for (const part of chunks(ids)) {
        // What each had before, to hand it back if the send doesn't happen.
        const rows = await db
          .select({ id: devices.id, token: devices.token, before: lastColumn(alert) })
          .from(devices)
          .where(and(inArray(devices.id, part), notYet(alert, date)));
        if (!rows.length) continue;
        // The update decides: a device another batch took since the select no longer matches.
        const taken = await db
          .update(devices)
          .set(setLast(alert, date))
          .where(
            and(
              inArray(
                devices.id,
                rows.map((r) => r.id),
              ),
              notYet(alert, date),
            ),
          )
          .returning({ id: devices.id });
        const won = new Set(taken.map((t) => t.id));
        out.push(...rows.filter((r) => won.has(r.id)));
      }
    } catch (error) {
      // A later chunk failed: hand back the earlier ones, or the queue's retry skips them.
      await d1Devices.release(out, alert, date);
      throw error;
    }
    return out;
  },
  async release(claimed, alert, date) {
    const byBefore = new Map<string | null, number[]>();
    for (const c of claimed) byBefore.set(c.before, [...(byBefore.get(c.before) ?? []), c.id]);
    for (const [before, ids] of byBefore)
      for (const part of chunks(ids))
        await db
          .update(devices)
          .set(setLast(alert, before))
          .where(and(inArray(devices.id, part), eq(lastColumn(alert), date)));
  },
  async remove(ids) {
    for (const part of chunks(ids)) await db.delete(devices).where(inArray(devices.id, part));
  },
};

/**
 * Candidates for an alert about `date`: devices not yet told. For Katha, only those that
 * asked for it. Every one is loaded; at v1's scale that is a small read, and it keeps the
 * time-zone rules in TypeScript (alerts.ts) rather than in SQL.
 */
export async function candidates(alert: AlertKind, date: string): Promise<AlertDevice[]> {
  return db
    .select({
      id: devices.id,
      timeZone: devices.timeZone,
      alertMode: devices.alertMode,
      alertTime: devices.alertTime,
      calendarDays: devices.calendarDays,
    })
    .from(devices)
    .where(
      alert === "katha"
        ? and(eq(devices.kathaReady, true), notYet(alert, date))
        : notYet(alert, date),
    );
}
