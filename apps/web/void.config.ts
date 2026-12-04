import { defineConfig } from "void/config";

// Only overrides live here; Void infers R2 from `void/storage` in crons/ and finds crons/ itself.
export default defineConfig({
  routing: {
    // A past day's page is final, so it is cached for a day: each date renders about once a
    // day, not on every visit (rendering a day costs ~28 ms of CPU; Workers Free allows 10).
    // `/` changes every morning, so it is only cached briefly, and today's dated page sets
    // its own shorter time (routes/$date.tsx). The theme lives in localStorage, never a
    // cookie: a cookie would make every request skip this cache.
    revalidate: { "/": 60, "*": 86400 },
    prerender: ["/2026-12-01"],
  },
});
