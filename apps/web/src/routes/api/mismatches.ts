/** Days whose recording didn't match their text: the ones worth checking against SGPC. */
import { createFileRoute } from "@tanstack/react-router";

import { listMismatches } from "@/pipeline/mismatch";
import { r2 } from "@/pipeline/r2";

export const Route = createFileRoute("/api/mismatches")({
  server: {
    handlers: {
      GET: async () =>
        Response.json(await listMismatches(r2), { headers: { "cache-control": "no-store" } }),
    },
  },
});
