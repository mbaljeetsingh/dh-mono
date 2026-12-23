/**
 * The pages' days: functions the browser calls and the server runs. What they run is in
 * days.server.ts.
 */
import { createServerFn } from "@tanstack/react-start";

import { dayPage, recordingCheck, todayPage } from "@/days.server";

export type { DateRange, DayPage, DayRow } from "@/days.server";

export const getDay = createServerFn({ method: "GET" })
  .validator((date: string) => date)
  .handler(({ data: date }) => dayPage(date));

export const getToday = createServerFn({ method: "GET" }).handler(() => todayPage());

export const checkRecordings = createServerFn({ method: "GET" })
  .validator((date: string) => date)
  .handler(({ data: date }) => recordingCheck(date));
