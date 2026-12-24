/**
 * A day as JSON, for the app: `/api/days/2026-12-01`, or `/api/days/today`. The same lookup
 * the pages use, so a past day nobody has opened is built on this first request.
 */
import { createFileRoute } from "@tanstack/react-router";

import { amritsarDate } from "@dh/core";

import { dayJson, todayJson } from "@/days.server";

export const Route = createFileRoute("/api/days/$date")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const today = params.date === "today";
        const day = today ? await todayJson() : await dayJson(params.date);
        if (!day) return Response.json({ error: "no Hukamnama for that date" }, { status: 404 });
        return Response.json(day, {
          headers: {
            // Today changes each morning and picks up timings during it, asked for as
            // "today" or by its date (the app loads a day by date); a past day changes only
            // when its read-along arrives. The read-along watches skip this (no-store), and
            // Void never caches /api.
            "cache-control": `public, max-age=${today || params.date === amritsarDate(new Date()) ? 60 : 600}`,
            "access-control-allow-origin": "*",
          },
        });
      },
    },
  },
});
