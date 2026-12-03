/**
 * D1 tables. No accounts in v1: a device is its Expo push token and what it asked to be
 * told. Change this file, then `pnpm exec void db generate` and commit the migration.
 */
import { sql } from "void/db";
import { integer, primaryKey, sqliteTable, text } from "void/schema-d1";

const timestamps = {
  createdAt: text("created_at")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`),
};

export const devices = sqliteTable("devices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** `ExponentPushToken[...]`. The only identity a device has, so it is unique. */
  token: text("token").notNull().unique(),
  platform: text("platform", { enum: ["ios", "android"] }).notNull(),
  /** IANA zone, e.g. `America/Vancouver`: "at my time" is the phone's wall clock. */
  timeZone: text("time_zone").notNull(),
  /** `published`: the moment it is out. `at_time`: at `alertTime` local, once it is out. */
  alertMode: text("alert_mode", { enum: ["published", "at_time"] }).notNull(),
  /** `HH:MM`, 24-hour, local to `timeZone`. Set only for `at_time`. */
  alertTime: text("alert_time"),
  kathaReady: integer("katha_ready", { mode: "boolean" }).notNull().default(true),
  /** Sangrand and Gurpurab reminders (see calendar_days). */
  calendarDays: integer("calendar_days", { mode: "boolean" }).notNull().default(true),
  /**
   * The last day each alert went out for. Several producers can pick the same device (the
   * publish sweep and the 15-minute window meet at the publish minute), so the consumer
   * skips a device that already has this day.
   */
  lastHukamnamaDate: text("last_hukamnama_date"),
  lastKathaDate: text("last_katha_date"),
  ...timestamps,
});

/** Sangrand, Gurpurab and the like, by Nanakshahi date as SGPC publishes them. */
export const calendarDays = sqliteTable(
  "calendar_days",
  {
    date: text("date").notNull(),
    kind: text("kind", { enum: ["sangrand", "gurpurab", "other"] }).notNull(),
    name: text("name").notNull(),
  },
  // Two observances can fall on one date.
  (t) => [primaryKey({ columns: [t.date, t.name] })],
);

/**
 * Fixed-window request counters for the device API. Void has no rate limiter in
 * framework mode, and D1 is already here and consistent, which KV is not.
 */
export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: integer("window_start").notNull(),
  count: integer("count").notNull(),
});

export type Device = typeof devices.$inferSelect;
