/** A reader opened a past day: align it now if the budget allows. See src/pipeline/archive.ts. */
import { createFileRoute } from "@tanstack/react-router";

import env from "../../../env.ts";
import { githubDispatchFrom } from "@/pipeline/align-trigger";
import { handlePrepare } from "@/pipeline/archive";
import { clientKey } from "@/pipeline/client-key";
import { r2 } from "@/pipeline/r2";
import { takeSlot } from "@/pipeline/rate-limit";

/**
 * align.yml runs started straight from readers' visits, per hour: site-wide, and one
 * visitor's (a client network, `clientKey`) share of them, so a single crawler or script
 * can't spend the hour's budget. Past either, the archive's 10-minute run starts them (4
 * days a run). Keeps crawlers walking the archive from starting thousands of GitHub runs;
 * real readers rarely come close.
 */
const STARTS_PER_HOUR = 12;
const STARTS_PER_VISITOR = 4;

/**
 * Visits an hour from one visitor that may ask BaniDB and SGPC about a day. Looser than the
 * starts, since most visits start nothing (already asked for), and a carrier's shared IPv4
 * address can be many readers.
 */
const TRIES_PER_VISITOR = 30;

export const Route = createFileRoute("/api/days/$date/prepare")({
  server: {
    handlers: {
      POST: ({ request, params }) => {
        const visitor = () => clientKey(request, env.IP_HASH_SALT);
        return handlePrepare(request, params.date, {
          store: r2,
          now: new Date(),
          fetch,
          dispatch: githubDispatchFrom({
            fetch,
            token: env.GITHUB_DISPATCH_TOKEN,
            repository: env.GITHUB_REPOSITORY,
          }),
          mayTry: async () => takeSlot(`align-tries:${await visitor()}`, TRIES_PER_VISITOR, 3600),
          startNow: async () =>
            (await takeSlot(`align-on-open:${await visitor()}`, STARTS_PER_VISITOR, 3600)) &&
            takeSlot("align-on-open", STARTS_PER_HOUR, 3600),
        });
      },
    },
  },
});
