/**
 * D1 tables. No accounts in v1: a device is its Expo push token and what it asked to be
 * told. Change this file, then `pnpm exec void db generate` and commit the migration.
 */
import { sql } from "void/db";
import { index, integer, sqliteTable, text } from "void/schema-d1";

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
  /** Name the day's Sangrand or Gurpurab (SGPC's Jantri, in @dh/core) in the morning alert. */
  calendarDays: integer("calendar_days", { mode: "boolean" }).notNull().default(true),
  /**
   * The last day each alert went out for. Both producers can pick the same device (the poll
   * at publication and the 15-minute cron), so the consumer skips a device that has this day
   * or a later one, and the date only moves forward.
   */
  lastHukamnamaDate: text("last_hukamnama_date"),
  lastKathaDate: text("last_katha_date"),
  ...timestamps,
});

/**
 * Fixed-window request counters for the device API. Void has no rate limiter in
 * framework mode, and D1 is already here and consistent, which KV is not.
 */
export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: integer("window_start").notNull(),
  count: integer("count").notNull(),
});

/**
 * One row for each day held in R2, made from its day file (src/pipeline/day-index.ts): what
 * the calendar's list and "This Hukamnama on other days" show without opening a file a day.
 */
export const dayIndex = sqliteTable(
  "day_index",
  {
    date: text("date").primaryKey(),
    /** The day's BaniDB verse ids, joined by commas: the same Hukamnama has the same ones. */
    verses: text("verses").notNull(),
    line: text("line").notNull(),
    ang: integer("ang").notNull(),
    raag: text("raag").notNull(),
    writer: text("writer").notNull(),
  },
  (table) => [index("day_index_verses").on(table.verses)],
);

export type Device = typeof devices.$inferSelect;
