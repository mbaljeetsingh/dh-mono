/** The other days with a day's Hukamnama, newest first: `/api/days/2026-12-23/same`. */
import { createFileRoute } from "@tanstack/react-router";

import { isCalendarDate } from "@dh/core";

import { sameHukamnama } from "@/pipeline/day-index";

export const Route = createFileRoute("/api/days/$date/same")({
  server: {
    handlers: {
      GET: async ({ params: { date } }) => {
        if (!isCalendarDate(date)) return Response.json({ error: "not a date" }, { status: 404 });
        return Response.json(await sameHukamnama(date), {
          headers: { "cache-control": "public, max-age=600", "access-control-allow-origin": "*" },
        });
      },
    },
  },
});
