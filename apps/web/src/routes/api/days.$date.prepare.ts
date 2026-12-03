/** A reader opened a past day: queue its alignment. See src/pipeline/archive.ts. */
import { createFileRoute } from "@tanstack/react-router";

import { handlePrepare } from "@/pipeline/archive";
import { r2 } from "@/pipeline/r2";

export const Route = createFileRoute("/api/days/$date/prepare")({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        handlePrepare(request, params.date, { store: r2, now: new Date() }),
    },
  },
});
