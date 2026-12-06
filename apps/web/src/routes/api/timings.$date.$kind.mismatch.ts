/** align.yml's report that a recording didn't match the day's text. See src/pipeline/mismatch.ts. */
import { createFileRoute } from "@tanstack/react-router";

import env from "../../../env.ts";
import { handleMismatchReport } from "@/pipeline/mismatch";
import { r2 } from "@/pipeline/r2";

export const Route = createFileRoute("/api/timings/$date/$kind/mismatch")({
  server: {
    handlers: {
      PUT: ({ request, params }) =>
        handleMismatchReport(request, params, { token: env.ALIGNER_TOKEN, bucket: r2 }),
    },
  },
});
