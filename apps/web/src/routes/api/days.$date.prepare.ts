/** A reader opened a past day: align it now if the budget allows. See src/pipeline/archive.ts. */
import { createFileRoute } from "@tanstack/react-router";

import env from "../../../env.ts";
import { githubDispatchFrom } from "@/pipeline/align-trigger";
import { handlePrepare } from "@/pipeline/archive";
import { r2 } from "@/pipeline/r2";
import { takeSlot } from "@/pipeline/rate-limit";

/**
 * Alignments started straight from a reader's visit, site-wide, per hour. Past it, the
 * archive's 10-minute run starts them (4 a run). Keeps crawlers walking the archive from
 * starting thousands of GitHub runs; real readers rarely come close.
 */
const STARTS_PER_HOUR = 12;

export const Route = createFileRoute("/api/days/$date/prepare")({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        handlePrepare(request, params.date, {
          store: r2,
          now: new Date(),
          fetch,
          dispatch: githubDispatchFrom({
            fetch,
            token: env.GITHUB_DISPATCH_TOKEN,
            repository: env.GITHUB_REPOSITORY,
          }),
          startNow: () => takeSlot("align-on-open", STARTS_PER_HOUR, 3600),
        }),
    },
  },
});
