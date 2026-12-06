# Hukamnama: tasks

As of 6 Dec 2026. `[x]` done, `[ ]` next; in-progress items are marked **In progress**. Items marked _(found in code)_ were not on the owner's list but the code shows them.

## Launch

- [x] Web deployed to Cloudflare with Void 1.13.0 at https://hukamnama.app and www (custom domains).
- [x] D1, R2, the push queue and 3 crons (poll, archive, alerts-at-time) created by Void.
- [x] Secrets `ALIGNER_TOKEN`, `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPOSITORY` set in Void.
- [x] GitHub repo `mbaljeetsingh/dh-mono` (public) with secret `DH_ALIGNER_TOKEN` and variable `DH_WEB_ORIGIN`.
- [ ] **Nearly done:** watch the first real morning poll. 5 Dec: the day was written at 02:30 UTC with `publishedAt`, push alerts reach phones, and the recitation's timings were merged. Done when: that morning's Katha timings are merged too (its recording lands around 03:45 UTC).
- [x] `PUSH_DRY_RUN` is `false` in production; alerts reach real phones (#2).
- [x] Void bug reported (voidzero-dev/void#1024) and fixed in 1.13.1: `void deploy` runs D1 migrations again, no `--skip-migrations`.
- [x] Workers plan decided (#17): Paid until about 4 Jan 2027, then Free with page caching and AI crawlers blocked.
- [ ] Check Workers Free holds (#35): `exceededResources` near zero about 7 Dec, and again in the first week on Free (5–11 Jan 2027).
- [ ] Scale push alerts (#53): fan the alert crons out over queue jobs. Not yet: act at a third of the CPU limit, ~10k devices or ~50k requests a day, or before launch if Paid lapses.
- [x] GitHub Actions cost: settled, the repo is public, so Actions minutes are free.
- [x] Deploy on every push to main (#27): `.github/workflows/deploy.yml`, D1 migrations included.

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
- [x] Push alert sign-up (#4): Settings → Alerts (when published, or at my time in 15-minute steps; Katha is ready), registers with `PUT /api/devices`, tapping an alert opens Today or that day. A TestFlight iPhone receives them.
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
- [x] Share PNGs uploaded to R2 each morning through `PUT /api/share/<date>/<format>` (#26).
- [x] Sangrand and Gurpurab alerts. The morning alert's title names the day, from the Jantri in `@dh/core`.
- [ ] Delete `packages/core/src/banidb-fixes.json` and the code that reads it once BaniDB fixes its dates (#40). Why: BaniDB has the wrong Hukamnama, or none, on 386 days we know of: nearly all 25 Jan–30 Jul 2019, where each date has the previous day's (24 and 25 Jan both have 2325), and 22 Nov–13 Dec 2019, where each has the next day's; most of 1–23 Jan 2019, much of 2003 and 15 Sep–11 Oct 2022 missing; 10 days in 2004–06 that answer 500; and scattered days 2002–2025. The file holds the right shabads from SGPC's own text; from 2015 on only where SGPC's recording aligns to SGPC's shabad and not BaniDB's (checked 6 Dec 2026, every year scanned). Reported on BaniDB's Slack on 4 Dec 2026; Uttamdeep Kaur is looking into it. Not a timezone shift: one shabad sits on two days, some days in the middle are right, and the API looks up a date with no time. Still open: 2005-06-25, 2005-08-30, 2017-07-13 (shabad uncertain); 2022-10-04 and 2022-10-11 (missing in BaniDB, and SGPC's text doesn't fit its recording); 55 days before 2015 where SGPC's text differs from BaniDB and there is no recording to settle it, and about 300 where SGPC's archive has no text (listed in #40). After adding dates to the file, redraw only their share images: run backfill-images.yml with `from`/`to` around each date or run of dates (set `from` too: it defaults to 2002-01-01), one range at a time, waiting for each to finish (a new run cancels a waiting one), not the whole archive (it redraws every day in the range, about 1.5 hours for all of them; 14 very long shabads such as 3406 never fit the Page image, so a full run always ends red). Done when: BaniDB's API matches the file on every date in it.
- [x] Post the Hukamnama to Instagram and Facebook each morning through Buffer (#31): `post-social.ts` in align.yml, `BUFFER_API_KEY` set. WhatsApp maybe later.
- Not doing: getting the Hukamnama earlier from SGPC's page (#37, closed 5 Dec 2026). It would gain about 1–2 hours, but it means a second source to maintain (scraping SGPC's HTML, matching it to BaniDB) and a risk of alerting the wrong shabad. BaniDB at about 8 AM IST is fine. Reopen if readers ask for it.

## Store and brand

- [x] The mark: ਹ across an open book; site icon and app icons.
- [x] APNs and FCM credentials in EAS (#3): a TestFlight build receives pushes.
- [ ] Builds on real phones (#5): iPhone build 6 is on TestFlight. Background audio and lock screen controls work on the iPhone. Left: install and test the Android APK.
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
