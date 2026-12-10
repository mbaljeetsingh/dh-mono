/**
 * Devices in D1, for the producers and the push consumer. Kept apart from the pure logic
 * (alerts.ts, push.ts) so those test without a database.
 */
import { and, db, eq, inArray, isNull, lt, or } from "void/db";

import { devices } from "../../db/schema.ts";
import type { AlertDevice, AlertKind } from "./alerts.ts";
import type { DeviceStore } from "./push.ts";

const lastColumn = (alert: AlertKind) =>
  alert === "hukamnama" ? devices.lastHukamnamaDate : devices.lastKathaDate;

/**
 * Not yet told about `date` for this alert, nor about a later day: a message for an older date
 * that arrives late (a retry, Expo's Retry-After) never goes to a device that has a newer one,
 * nor moves its date back. Dates are YYYY-MM-DD, so they compare as strings.
 */
const notYet = (alert: AlertKind, date: string) =>
  or(isNull(lastColumn(alert)), lt(lastColumn(alert), date));

/** D1 caps bound parameters per statement at 100; batches are at most 100 ids plus a date. */
const ID_CHUNK = 90;
const chunks = <T>(items: readonly T[]) =>
  Array.from({ length: Math.ceil(items.length / ID_CHUNK) }, (_, i) =>
    items.slice(i * ID_CHUNK, (i + 1) * ID_CHUNK),
  );

export const d1Devices: DeviceStore = {
  async pending(ids, alert, date) {
    const rows = await Promise.all(
      chunks(ids).map((part) =>
        db
          .select({ id: devices.id, token: devices.token })
          .from(devices)
          .where(and(inArray(devices.id, part), notYet(alert, date))),
      ),
    );
    return rows.flat();
  },
  async markSent(ids, alert, date) {
    const set = alert === "hukamnama" ? { lastHukamnamaDate: date } : { lastKathaDate: date };
    for (const part of chunks(ids))
      await db
        .update(devices)
        .set(set)
        .where(and(inArray(devices.id, part), notYet(alert, date)));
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
      createdAt: devices.createdAt,
    })
    .from(devices)
    .where(
      alert === "katha"
        ? and(eq(devices.kathaReady, true), notYet(alert, date))
        : notYet(alert, date),
    );
}
