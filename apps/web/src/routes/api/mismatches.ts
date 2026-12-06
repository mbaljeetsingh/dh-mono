/** Days whose recording didn't match their text: the ones worth checking against SGPC. */
import { createFileRoute } from "@tanstack/react-router";

import { listMismatches } from "@/pipeline/mismatch";
import { r2 } from "@/pipeline/r2";

export const Route = createFileRoute("/api/mismatches")({
  server: {
    handlers: {
      GET: async () =>
        Response.json(await listMismatches(r2), {
          // Each request lists R2; five minutes is fresh enough for checking BaniDB's dates.
          headers: { "cache-control": "public, max-age=300" },
        }),
    },
  },
});
