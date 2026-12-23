/** A month's days, each by its line, newest first: `/api/months/2026-12`. */
import { createFileRoute } from "@tanstack/react-router";

import { amritsarDate, isCalendarDate } from "@dh/core";

import { daysOfMonth } from "@/pipeline/day-index";

export const Route = createFileRoute("/api/months/$month")({
  server: {
    handlers: {
      GET: async ({ params: { month } }) => {
        if (!isCalendarDate(`${month}-01`))
          return Response.json({ error: "not a month" }, { status: 404 });
        // This month gains a day each morning, soon after the Hukamnama is out.
        const now = amritsarDate(new Date()).startsWith(month);
        return Response.json(await daysOfMonth(month), {
          headers: {
            "cache-control": `public, max-age=${now ? 60 : 600}`,
            "access-control-allow-origin": "*",
          },
        });
      },
    },
  },
});
