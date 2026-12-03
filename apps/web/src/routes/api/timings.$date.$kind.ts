/** The aligner's upload (align.yml). See src/pipeline/timings-upload.ts. */
import { createFileRoute } from "@tanstack/react-router";

import env from "../../../env.ts";
import { mergePastDay } from "@/pipeline/archive";
import { r2 } from "@/pipeline/r2";
import { handleTimingsUpload } from "@/pipeline/timings-upload";

export const Route = createFileRoute("/api/timings/$date/$kind")({
  server: {
    handlers: {
      PUT: ({ request, params }) =>
        handleTimingsUpload(request, params, {
          token: env.ALIGNER_TOKEN,
          bucket: r2,
          merge: (date) => mergePastDay(date, { store: r2, fetch, now: new Date() }),
        }),
    },
  },
});
