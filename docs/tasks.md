# Hukamnama: tasks

As of 3 Dec 2026. `[x]` done, `[ ]` next; in-progress items are marked **In progress**. Items marked _(found in code)_ were not on the owner's list but the code shows them.

## Launch

- [x] Web deployed to Cloudflare with Void 1.13.0 at https://hukamnama.app and www (custom domains).
- [x] D1, R2, the push queue and 3 crons (poll, archive, alerts-at-time) created by Void.
- [x] Secrets `ALIGNER_TOKEN`, `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPOSITORY` set in Void.
- [x] GitHub repo `mbaljeetsingh/dh-mono` (private) with secret `DH_ALIGNER_TOKEN` and variable `DH_WEB_ORIGIN`.
- [ ] Watch the first real morning poll (22:00 UTC). Done when: today's day is written with `publishedAt`, align.yml runs for both kinds, and both timings are merged.
- [ ] Turn `PUSH_DRY_RUN` to `false`. Why: until then every alert is only logged. Do it after one morning's dry-run alert looks right in the logs.
- [ ] Report the Void bug: deploy works only with `--skip-migrations`, because the D1 migration step removes `.wrangler/deploy/config.json`. Done when: an issue is filed and D1 migrations have a known way to run.
- [ ] Decide the Workers plan: Free or Paid ($5/month). Why: check whether SSR fits the free plan's CPU limit.
- [ ] Decide GitHub Actions cost _(found in code)_. Why: the repo is private, and each align run (one per recording, up to 16 a night from the sweep, plus readers opening past days) also installs ffmpeg and Chromium. Options: public repo, smaller sweep, or skip share rendering for past days.

## Web

- [x] Day page per date, any date since 2002, built on first view.
- [x] Player with read-along, Now Playing, line sheet, settings (Lines/Page, Reset), share menu, On this day, Important days from the Jantri.
- [x] Past-day read-along: `POST /api/days/<date>/prepare` on open, 30-second re-check, lines light without a reload.
- [x] Store badges ready, greyed out until the listings are live.
- [ ] Wire share images _(found in code)_: `makeShareImage` returns null and `shareImagesReady = false` in `apps/web/src/lib/share-image.ts`. Done when: Status image and Download image serve the day's PNGs from R2.
- [ ] Enable the store badges. Done when: `STORE_URLS` in `src/lib/stores.ts` holds both listing URLs.
- [ ] Fix stale comments _(found in code)_: `day.ts` header (single writer, immutable, CLI/MCP), align.yml's `date` input ("Must be today"), "once R2 exists" in align.yml and `render.ts`.

## Mobile

- [x] Four tabs, mini player, Now Playing (recitation and Katha with chapters), line sheet, Calendar from the Jantri, Vaak, Saved.
- [x] Days from hukamnama.app, kept in MMKV.
- [x] `com.beejaysoft.hukamnama`, scheme `hukamnama`.
- [x] EAS project `@beejaysoft/hukamnama` with `eas.json` (development, preview, production).
- [x] App icons (iPhone, Android adaptive and themed), splash, favicon.
- [x] Lines/Page moved into Settings (Layout), as on the web.
- [x] Hermes `toSorted` crash fixed (`sort()` instead).
- [ ] **In progress:** push alert sign-up: expo-notifications, Settings → Alerts (when published, or at my time in 15-minute steps; Katha is ready), registers with `PUT /api/devices`, tapping an alert opens Today or that day. Uncommitted. Done when: a native rebuild runs and a real phone receives a push.
- [ ] Wire the Status image _(found in code)_: `statusImage` returns null and `STATUS_IMAGE_READY = false` in `src/utils/share-image.ts`. Done when: the share menu offers the day's PNG from R2.
- [ ] Ask the server to align a past day when opened (`POST /api/days/<date>/prepare`) and re-check for timings. Why: parity with web; today past days only light if someone else opened them.
- [ ] On this day. Why: parity with web.
- [ ] Reset in Settings. Why: parity with web.
- [ ] Open deep links (`?t=`, `?line=`, `audio=katha`). Why: the app shares these links but does not open them.
- [ ] First-run flow from the blueprint: welcome, reading preferences, alert time, then the system prompt.
- [ ] Offline: last 30 days of text, today's audio on Wi-Fi. Why: in the blueprint's MVP; today only days already opened are kept.
- [ ] Update Expo 58.1.0 → 58.1.1.
- [ ] Check Oxlint covers React hooks rules. Why: no react-hooks rules are configured in the root `vite.config.ts`.

## Pipeline

- [x] Poll cron: today's day, `today.json`, timings merge, align dispatch, publish and Katha alerts.
- [x] Aligner end to end: dispatch, align, upload, merge (27 Oct 2026 recitation timings merged).
- [x] Archive cron: `pending/` markers, nightly sweep, past days built and aligned.
- [x] Alerts-at-time cron and push queue (Expo, receipts, dead-token removal).
- [x] Devices API with validation and rate limits.
- [x] Fixed "Illegal invocation": call `fetch` bare in the GitHub dispatch and Expo send (`deps.fetch()` throws on Workers).
- [ ] Upload share PNGs to R2 at `share/<date>/{status,post,line}.png` _(found in code)_. Why: `AGENTS.md` says they belong there; align.yml keeps them only as a run artifact. Done when: today's three PNGs are in R2 each morning.
- [ ] Sangrand and Gurpurab alerts. Why: `calendar_days` and the device flag exist; nothing fills or sends them.

## Store and brand

- [x] The mark: ਹ across an open book; site icon and app icons.
- [ ] APNs and FCM credentials through EAS. Done when: a production-signed build receives a push.
- [ ] EAS preview build on a phone.
- [ ] App Store Connect and Play Console records.
- [ ] Store listings (text, screenshots), then submit.
- [ ] Decide the share-image handle: `packages/share-card/src/layout.ts` prints `@dailyhukamnama`. Confirm those social accounts are held, or switch to `hukamnama.app`.
- [ ] Decide whether to create a GitHub organisation (`dailyhukamnama` was free).

## Second wave

- [ ] Widgets (iOS and Android): the Rahao line, refreshed when the Hukamnama arrives.
- [ ] Katha chapters and "now explaining": the basics are built in both apps (current line, chapter list). Decide what, if anything, is left for the second wave. (Seek-bar tick marks were dropped on purpose: "they meant little to listeners".)
- [ ] Sangrand and Gurpurab calendar alerts (see Pipeline).
- [ ] My days: a reader's own dates, with that day's Hukamnama each year.
- [ ] Gurdwara TV screen (the blueprint marked it "skip"; decide first).
- [ ] Embed script for Gurdwara websites.

## Open questions

- [ ] Evening (Sandhia) Hukamnama: wanted, and from what source?
- [ ] Ask SGPC for permission to keep audio (for offline and a podcast)?
- [ ] Katha transcript in v1 or not?
