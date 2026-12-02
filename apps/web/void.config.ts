import { defineConfig } from "void/config";

// Only overrides live here; Void infers R2 from `void/storage` in crons/ and finds crons/ itself.
export default defineConfig({
  routing: {
    // A day's page is final once its Hukamnama is out, but `/` changes every morning, so it
    // is only cached briefly. The theme lives in localStorage, never a cookie: a cookie
    // would make every request skip this cache.
    revalidate: { "/": 60, "*": 3600 },
    prerender: ["/2026-12-01"],
  },
});
