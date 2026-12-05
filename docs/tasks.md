# Hukamnama: tasks

As of 3 Dec 2026. `[x]` done, `[ ]` next; in-progress items are marked **In progress**. Items marked _(found in code)_ were not on the owner's list but the code shows them.

## Launch

- [x] Web deployed to Cloudflare with Void 1.13.0 at https://hukamnama.app and www (custom domains).
- [x] D1, R2, the push queue and 3 crons (poll, archive, alerts-at-time) created by Void.
- [x] Secrets `ALIGNER_TOKEN`, `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPOSITORY` set in Void.
- [x] GitHub repo `mbaljeetsingh/dh-mono` (public) with secret `DH_ALIGNER_TOKEN` and variable `DH_WEB_ORIGIN`.
- [ ] Watch the first real morning poll (22:00 UTC). Done when: today's day is written with `publishedAt`, align.yml runs for both kinds, and both timings are merged.
- [ ] Turn `PUSH_DRY_RUN` to `false`. Why: until then every alert is only logged. Do it after one morning's dry-run alert looks right in the logs.
- [ ] Report the Void bug: deploy works only with `--skip-migrations`, because the D1 migration step removes `.wrangler/deploy/config.json`. Done when: an issue is filed and D1 migrations have a known way to run.
- [ ] Decide the Workers plan: Free or Paid ($5/month). Why: check whether SSR fits the free plan's CPU limit.
- [x] GitHub Actions cost: settled, the repo is public, so Actions minutes are free.
- [ ] Deploy on every push to main (#27). Parked: deploying by hand for now.

## Web

- [x] Day page per date, any date since 2002, built on first view.
- [x] Player with read-along, Now Playing, line sheet, settings (Lines/Page, Reset), share menu, On this day, Important days from the Jantri.
- [x] Past-day read-along: `POST /api/days/<date>/prepare` on open, 30-second re-check, lines light without a reload.
- [x] Store badges ready, greyed out until the listings are live.
- [ ] Enable the store badges. Done when: `STORE_URLS` in `src/lib/stores.ts` holds both listing URLs.
- [x] Fix stale comments _(found in code)_: `day.ts` header (single writer, immutable, CLI/MCP), align.yml's `date` input ("Must be today"), "once R2 exists" in align.yml and `render.ts`.

## Mobile

- [x] Four tabs, mini player, Now Playing (recitation and Katha with chapters), line sheet, Calendar from the Jantri, Random, Saved.
- [x] Days from hukamnama.app, kept in MMKV.
- [x] `com.beejaysoft.hukamnama`, scheme `hukamnama`.
- [x] EAS project `@beejaysoft/hukamnama` with `eas.json` (development, preview, production).
- [x] App icons (iPhone, Android adaptive and themed), splash, favicon.
- [x] Lines/Page moved into Settings (Layout), as on the web.
- [x] Hermes `toSorted` crash fixed (`sort()` instead).
- [ ] **Built (7729646), testing:** push alert sign-up: expo-notifications, Settings → Alerts (when published, or at my time in 15-minute steps; Katha is ready), registers with `PUT /api/devices`, tapping an alert opens Today or that day. Done when: a real phone receives a push.
- [x] Ask the server to align a past day when opened (`POST /api/days/<date>/prepare`) and re-check for timings. Why: parity with web; today past days only light if someone else opened them.
- [x] On this day (#9) and Reset in Settings (#10), as on the web.
- [x] Open hukamnama.app links at the same place (#11). `assetlinks.json` has the EAS keystore's SHA-256; add the Play App Signing key's once the app is on Play.
- [x] Read-along in Page view: the lit verse keeps full ink, the rest step back (web too).
- [x] A day loading shows a skeleton (web too).
- [x] First-run flow from the blueprint: welcome, reading preferences, alert time, then the system prompt (#12).
- [ ] Offline: last 30 days of text, today's audio on Wi-Fi. Why: in the blueprint's MVP; today only days already opened are kept.
- [x] Expo 58.1.1 (#18); Oxlint's React hooks rules on (#16).

## Pipeline

- [x] Poll cron: today's day, `today.json`, timings merge, align dispatch, publish and Katha alerts.
- [x] Aligner end to end: dispatch, align, upload, merge (27 Oct 2026 recitation timings merged).
- [x] Archive cron: `pending/` markers, nightly sweep, past days built and aligned.
- [x] Alerts-at-time cron and push queue (Expo, receipts, dead-token removal).
- [x] Devices API with validation and rate limits.
- [x] Fixed "Illegal invocation": call `fetch` bare in the GitHub dispatch and Expo send (`deps.fetch()` throws on Workers).
- [ ] Upload share PNGs to R2 at `share/<date>/{status,post,line}.png` _(found in code)_. Why: `AGENTS.md` says they belong there; align.yml keeps them only as a run artifact. Done when: today's three PNGs are in R2 each morning.
- [x] Sangrand and Gurpurab alerts. The morning alert's title names the day, from the Jantri in `@dh/core`.
- [ ] Delete `packages/core/src/banidb-fixes.json` and the code that reads it once BaniDB fixes its dates (#40). Why: BaniDB has the wrong Hukamnama, or none, on 216 days we know of, nearly all 25 Jan–30 Jul 2019, where each date has the previous day's (24 and 25 Jan both have 2325), plus most of 1–23 Jan 2019 missing and 10 days in 2004–06 that answer 500; the file holds the right shabads from SGPC's own text and recordings. Reported on BaniDB's Slack on 4 Dec 2026; Uttamdeep Kaur is looking into it. Not a timezone shift: one shabad sits on two days, some days in the middle are right, and the API looks up a date with no time. Still open: 2005-06-25, 2005-08-30, 2017-07-13 (shabad uncertain), and years other than 2019 were only sampled. Done when: BaniDB's API matches the file on every date in it.
- [ ] Post the Hukamnama to Instagram and Facebook each morning through Buffer (#31). Waiting on the owner: accounts, Buffer, and the `BUFFER_API_KEY` secret; full steps in the issue. Facebook and Instagram first; WhatsApp maybe later.

## Store and brand

- [x] The mark: ਹ across an open book; site icon and app icons.
- [ ] APNs and FCM credentials through EAS. Done when: a production-signed build receives a push.
- [ ] EAS preview build on a phone (APK built; install it).
- [x] App Store Connect and Play Console records (Play: "Hukamnama App"; iOS build 3 sent to TestFlight).
- [x] Privacy policy at https://hukamnama.app/privacy/; store form answers in `apps/mobile/store/privacy-answers.md`.
- [ ] Store listings (text, screenshots), then submit.
- [x] Share images print `hukamnama.app` (#15).

## Second wave

- [ ] Katha chapters and "now explaining": the basics are built in both apps (current line, chapter list). Decide what, if anything, is left for the second wave. (Seek-bar tick marks were dropped on purpose: "they meant little to listeners".)
- [x] Sangrand and Gurpurab calendar alerts (see Pipeline).

Dropped on 3 Dec 2026 as nice-to-haves: widgets, My days, the Gurdwara screen and embed, a Katha transcript in v1.

## Open questions

- [ ] Evening (Sandhia) Hukamnama: wanted, and from what source?
- [ ] Ask SGPC for permission to keep audio (for offline and a podcast)?
