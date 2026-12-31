# AGENTS.md

**Hukamnama** (hukamnama.app, `com.beejaysoft.hukamnama`): the daily Hukamnama from Sri Darbar Sahib, read the way it sits on the Ang and heard with its own recitation and Katha, every line lit as it is read. iOS, Android and web. The blueprint (research, screens, decisions) is https://claude.ai/artifact/DdhghX8vtDNYzfqLPHZvgD.

## Principles

- **Don't rebuild what already works.** Gurdwara screens, live Kirtan, recordings and Gurbani search are done well elsewhere (live Kirtan and recordings are our own Kirtan Player, kp-mono). Hukamnama is for what nobody does yet: read-along with the Hukamnama's own audio, Katha you can follow line by line, an alert the moment it's published, and a WhatsApp Status image worth sharing.
- **Keep it simple.** Four tabs (Today, Calendar, Random, Saved), one player above them. No sign-in in v1: everything a person saves stays on the phone.
- **System by default** (follows the phone or browser), with Light and Dark to choose. Share images are always light. Now Playing always uses the dark palette.
- **Ornament lives on share images only.** The "Darbar" frame (a thin amber rule, small rosette corners, lotus divider; `packages/share-card/src/frame.ts`) is drawn on the WhatsApp Status and other share images. The web and the app show no border at all, just the Gurbani on the background. The frame stays thin: the Gurbani needs the room. All ornament is our own SVG, never stock art.
- **Share images are drawn by Chromium, not Satori in the Worker.** Satori's Worker-capable build mis-shapes Gurmukhi (sihari, pairin), and the build that shapes it right can't load its HarfBuzz in a Worker. The test is in `packages/share-card/README.md`. The PNGs are made in the morning GitHub Action (`tools/share-render`) and belong in R2 at `share/YYYY-MM-DD/{status,post,line,preview}.png`.
- **One file per day is the contract.** Every surface reads `Day` (`packages/core/src/day.ts`) and nothing else, but for two lists that would mean opening every day's file: the days of a month, and the other days of a Hukamnama. Those come from the day index (see The pipeline), which is only ever made from day files. Only the poll cron (`apps/web/crons/`) talks to BaniDB and to SGPC's Hukamnama text, except the app's Random tab, which fetches `/v2/random` itself until an API serves it. The GitHub Actions tools (`tools/`) read days from the site (`/api/days/<date>`), so their text is the day's; run by hand without `ORIGIN`, they ask BaniDB through `@dh/core`'s `banidbUrlFor`.

## Layout

The structure follows each tool's own standard rather than inventing one: Vite+'s monorepo template (`apps/`, `packages/`, `tools/`), Void's app conventions inside the web app, Expo's recommended app layout inside the mobile app, and internal packages that export TypeScript source, as create-t3-turbo does.

```
apps/
  web/              TanStack Start + Void. One Cloudflare deployment holds everything server-side:
    src/routes/       pages and API routes (TanStack Start); routeTree.gen.ts is generated
    src/components/   page parts; ui/ is shadcn on Base UI (components.json)
    src/days.server.ts the only way pages and /api/days/<date|today> get a Day: R2, a past day built
                      on first view (refreshDay), the fixtures while R2 is empty,
                      and `checkRecordings`, the HEAD of SGPC's files (no CORS, so not from the browser).
                      Pages call it through days.ts, so none of it is sent to the browser
    src/lib/          the page's rules: player.ts (one <audio>, Media Session), settings.ts
                      (localStorage → attributes on <html>), recording.ts (play/light gate),
                      katha-places.ts (where a Katha was left, localStorage); the timeline (lit line, skips),
                      Katha places' rules and deep links (`?t=`, `?line=`, `audio=katha`) are @dh/core's
    src/poll-hukamnama.ts  the poll's logic and its tests, kept out of crons/ (every file there is a job)
    src/pipeline/     timings merge, aligner trigger, alert timing, Expo sending, device API (tested), day index
    crons/            scheduled jobs, thin wrappers over src/: the morning poll, the 15-minute alerts,
                      the archive (past days, and the nightly sweep)
    queues/           queue consumers: push.ts sends through Expo
    db/               schema.ts + migrations/ (D1: devices, rate limits, the day index)
    env.ts            validated server values (`void/env`); all optional, see "The pipeline"
    void.config.ts    Void overrides only (caching, prerender); resources are inferred from code
    void.lock.json    written by Void, committed; .void/ and .cloudflare/ are generated and ignored
  mobile/           Expo SDK 58, per Expo's structure guide (Expo Router, NativeWind v5, MMKV, expo-audio):
    src/app/          routes only: every file is a route ((tabs)/, day/[date], line/[verse] sheet, now-playing, settings, welcome)
    src/screens/      screen bodies the routes render; private parts colocated
    src/components/   reusable UI (mini player, lit-line wash); React Native Reusables copies in components/ui/
    src/audio/        the one player (expo-audio driver), downloads (expo-file-system) and where each Katha was left, store instances outside every screen
    src/hooks/        theme, reading settings, which Day, the site's two lists, saved items, share
    src/utils/        plain TypeScript, tested with `vp test` (no React Native imports): player store, downloads, days (fetched from /api/days, kept in MMKV), calendar, saved
    scripts/          serve-audio.ts: local copies of a day's audio for testing read-along after SGPC moves on
    src/global.css    NativeWind's theme: imports @dh/tokens/tokens-native.css
    assets/, app.json (ios/ and android/ are generated by prebuild and ignored)
packages/
  core/             @dh/core: the Day contract (Zod), BaniDB → Day mapping, SGPC's text → BaniDB's shabads, read-along and the timeline, Gurmukhi helpers. No framework
  tokens/           @dh/tokens: kp-mono's palette, copied so Hukamnama and Kirtan Player look like one family
  share-card/       @dh/share-card: the share images' layout (HTML), Darbar frame (SVG builders) and auto-fit
tools/
  aligner/          Python read-along job (uv), run by GitHub Actions; see its README
  share-render/     renders a Day's share images to PNG with Chromium, in the morning align run,
                    posts today's to Instagram and Facebook through Buffer (post-social.ts), and draws
                    past days' (backfill.ts, run by hand from backfill-images.yml)
```

Rules that come with it:

- **No separate Worker apps.** In Void, crons and queues live in the app that deploys them, so the poll job and push sender are folders in `apps/web`, not apps of their own.
- **A new package only when a second app needs the code.** Until then it stays in the app.
- **Packages export their TypeScript source** (`"exports": { ".": "./src/index.ts" }`); Vite and Metro both read it, so there is no build step.
- **Files are kebab-case; tests sit next to the file they test** (`read-along.ts`, `read-along.test.ts`). A model or simulation test that drives one file through many runs is named after it with `-model` (`downloads-model.test.ts`).
- **One lint and format config, at the root** (`vite.config.ts`). Package-specific rules go in its `overrides`, never in package configs (Vite+'s rule).
- **Shared versions go in the pnpm catalog** (`pnpm-workspace.yaml`), referenced as `catalog:`.

`packages/core/fixtures/day-2026-12-01.json` is a real day: BaniDB's response for 1 Dec 2026 plus line timings from the first aligner probe on that day's SGPC audio. Every app starts from it until the poll cron writes real days. Rebuild it with `vp run @dh/core#fixture`.

## Commands

```bash
vp install                 # after pulling
vp check                   # format + lint + type-check, whole repo
vp run -r test             # tests in every package
vp run ready               # check and test: run before every push
```

In `apps/web`, `pnpm dev` serves the site at https://hukamnama.localhost through [portless](https://portless.sh), as kp-mono does (`/` is the newest day, `/YYYY-MM-DD` any day held). Crons don't fire in dev: the dev server prints a `curl` with a trigger token for `/__void/scheduled`, and the poll then writes to local R2 under `.void/`.

Reading settings never touch a cookie (it would bypass Void's cache): the server renders every view and translation, and a `<head>` script writes the reader's choices onto `<html>` for CSS to apply before first paint (`src/lib/settings.ts`). Lines light only when the recording's Last-Modified matches the timings (`src/lib/recording.ts`); when SGPC won't tell our server (it has answered it 403 since 30 Dec 2026), the recording plays, and lights once the player has loaded it and finds it as long as the timed one (`lengthMatches`); SGPC sometimes uploads a day's file again, so to keep a day you can always test read-along on, save copies while the timings match (`curl -R -o apps/web/.dev-audio/recitation-YYYY-MM-DD.mp3 <url>`, likewise `katha-…`). The dev server serves them at `/dev-audio/` and the page falls back to them when they match; they are gitignored and never deployed.

The mobile app needs a dev build (MMKV is a native module, so Expo Go can't run it). From `apps/mobile`, with a UTF-8 locale (`LANG=en_US.UTF-8`); CocoaPods fails under any other:

```bash
pnpm exec expo run:ios     # prebuild, pods, build and install on the simulator, then Metro
```

Use `pnpm exec`, not `npx`: the root `devEngines` rejects npm.

In the app, lines light only when the file at the audio URL is the one the timings were made from (`timingsMatch`); SGPC sometimes uploads a day's file again. To test read-along on a past day, serve saved copies (`vpx scripts/serve-audio.ts <dir>` from `apps/mobile`, files named `hukamnama-YYYY-MM-DD.mp3` and `katha-YYYY-MM-DD.mp3`, mtime set to the fixture's `lastModified`) and set Settings → Developer → Audio server to `http://localhost:8790`.

The app gets its days from https://hukamnama.app, or `EXPO_PUBLIC_API_ORIGIN` if set (a staging build), or in a dev build from Settings → Developer → Day server (for example the local `pnpm dev`). Until a day is fetched it has the fixtures. Every day it fetches is kept in MMKV. If today can't be fetched, it asks again by itself while in front, and says so under the date.

Offline: any day's recordings can be downloaded, each on its own (the ↓ at the end of its button, on the day's page and its Saved card); downloading saves the day, since recordings are kept only for saved days. They go to the app's cache folder (not backed up; the phone may clear it, and the app then shows ↓ again), and play from there with the Last-Modified SGPC gave at download, so lines light offline. Un-saving a day asks, then deletes them. The two lists open offline as last fetched, and the calendar's fills in from the days opened since the app started. A download pauses when the app goes to the background and carries on when it's back; one cut off without a pause starts again on ↻. Tapping ↻ asks: resume, or delete what came.

## The pipeline

**Recordings.** Every day has its own dated files at SGPC: `hukamnamaaudio/SGPCNETddmmyy.mp3` (recitation, from January 2016) and `kathaaudio/kathaddmmyy.mp3` (Katha, from January 2013). `@dh/core`'s `sgpcAudioUrl` builds them and `recordingFor(day, kind)` gives any day its recording, stored or not. We stream from SGPC and keep no audio on our servers; the app keeps only the recordings a person downloads (see Offline above). SGPC now and then uploads a day's file again (15 Jun 2025's carries 19 Jun), so timings are tied to the file by `lastModified`, never by the date it falls on.

**One writer per file.** Day files are written only by `src/poll-hukamnama.ts`: `pollHukamnama` (run by `crons/poll-hukamnama.ts`) writes today's day and `today.json`; `refreshDay` (run by `crons/archive.ts`) writes past days, and never the day `today.json` is on. Anything else with something for a day leaves it beside the day for them to fold in:

| R2 key                                                          | Written by                                                      | Read by       |
| --------------------------------------------------------------- | --------------------------------------------------------------- | ------------- |
| `days/<date>.json`                                              | the poll (today), the archive (past days)                       | every surface |
| `today.json`                                                    | the poll only                                                   | every surface |
| `timings/<date>/<kind>.json` (`kind` = `recitation` \| `katha`) | `PUT /api/timings/<date>/<kind>` (from align.yml)               | poll, archive |
| `timings/<date>/<kind>.requested`                               | poll or archive, once GitHub accepts a dispatch                 | poll, archive |
| `mismatch/<date>/<kind>.json`                                   | `PUT /api/timings/<date>/<kind>/mismatch` (from align.yml)      | poll, archive |
| `pending/{align,merge,text}/<date>`                             | `POST …/prepare`, the upload endpoint, the sweep or the archive | the archive   |
| `alerts/<date>/{hukamnama,katha}`                               | the poll, once that day's alert is queued                       | the poll      |
| `sgpc/<date>`                                                   | the poll, when SGPC's text matched shabads in BaniDB            | poll, archive |
| `sweep/align-next`, `sweep/text-next`                           | the nightly sweep (its cursors)                                 | the sweep     |
| `sweep/index-next`                                              | the archive, while it fills the day index (its cursor)          | the archive   |

The poll and the archive merge an upload only when its `url` and `lastModified` are exactly the day's audio's (`mergeTimings` in `src/pipeline/timings.ts`): an upload for an earlier upload of the file is never merged; one for a recording not seen yet waits for a later run, unless SGPC won't tell our server about it: then the file the aligner downloaded is the day's, or replaces an older one that has no timings. It must also be made from the day's text: the aligner names it (`text`, the day's verse ids), so a run started before the text changed (BaniDB's shabads, then SGPC's) is never merged, and the run started for the new text replaces it. The poll runs every 2 minutes 22:00–01:58 UTC, every 5 minutes to 07:55 UTC, because the Katha recording lands hours after the Hukamnama (03:47 UTC on 2 Dec 2026) and timings follow it by minutes, and every 15 minutes to 12:45 UTC, so late timings (and their "Katha is ready") still arrive that day.

**The morning, in order:**

1. The poll writes a new day, as soon as SGPC has it. SGPC publishes the Hukamnama and BaniDB copies it, sometimes hours later (8 Dec 2026), with the wrong shabad or only part of it (7 Dec 2026, without its pauri). So the poll asks SGPC first (`SGPC_HUKAMNAMA_URL`, a date not out yet answers `supported: false`), finds SGPC's text among BaniDB's shabads on its Ang and the Angs either side (`matchSgpc`), and builds the day from those shabads in BaniDB, with their translations. A long bani read a few pauris a day (Oankar, Anand Sahib, Sidh Gosht) is one long shabad in BaniDB, so the day is then just the stretch SGPC read (`ShabadPick`), not the whole bani. Only when SGPC can't say (not out, unreachable, no clean match) does it take BaniDB's `/today`. The shabads SGPC settled go to `sgpc/<date>`; the archive rebuilds that day from them, and BaniDB's `/today` never replaces them. On that Amritsar date, until `alerts/<date>/hukamnama` says it's done (so a failed send is retried), it queues "Sri Darbar Sahib Hukamnama" (the Rahao line as the body) for the devices due (`dueNow`): `published` ones, and `at my time` ones whose time was held for it or came in the 3 hours before. An `at my time` alert never brings yesterday's as today's: when its time comes and the newest day is older than today both in Amritsar and on the phone (`heldFor`), it waits for the new day; the app says so under the time. A day out after 07:00 IST says "Out later than usual" in the alerts of its first half hour (`publishedLate`).
2. For each of today's recordings with no timings, the poll starts `align.yml` (`workflow_dispatch`, inputs `date` and `kind`); a failed dispatch is retried next poll. A run that leaves no timings is tried again an hour later, three times in all; a new recording or corrected text starts the count afresh. While SGPC refuses our server (403 to everything since 30 Dec 2026, though it still answers GitHub), the poll can't see whether a recording is there, so it starts the run anyway, every hour until there are timings (the Katha's not before 08:45 IST), and a run for one of today's recordings waits up to 48 minutes for its file. The text then comes from BaniDB alone, since SGPC's is on the same server. A run whose recording matches none of the day's text (BaniDB has another day's under that date) isn't a failure: align.yml PUTs a report to `/api/timings/<date>/<kind>/mismatch` and ends green, the day keeps its text and audio without lit lines, and it isn't aligned again until its text or file changes (today's is, every hour, while SGPC refuses our server: it may have replaced the file).
3. align.yml aligns that kind and PUTs the output to `/api/timings/<date>/<kind>` (bearer `ALIGNER_TOKEN`), which validates it and stores it under `timings/`.
4. The next poll merges it. When Katha chapters first reach today's day, it queues "Sri Darbar Sahib Katha" for devices that asked for it.
5. `crons/alerts-at-time.ts`, every 15 minutes, runs the same rule: each device has one moment a day (its time, by its IANA zone, DST included, or publication) and is sent in the half hour after it, if it had registered by then.
6. `queues/push.ts` sends each message (≤100 devices) as one Expo request, one batch at a time, skips devices already told about that day or a later one, marks them told only once Expo has the message, deletes tokens Expo calls `DeviceNotRegistered` in a ticket or, 15 minutes later, a receipt.

**Past days** (`src/pipeline/archive.ts`, `crons/archive.ts` every 10 minutes): works through `pending/` markers, `align` first (at most 8 a run, so it can't starve the rest), then `merge`, then `text`, newest dates first, 20 days a run. A date that fails (BaniDB down, a dispatch refused) is logged and skipped; its marker goes after a day. Asking for a date again keeps the first time it was asked.

- Any date from 2002-01-01 to the newest day held opens: the page or `/api/days/<date>` builds a past day nobody has opened (BaniDB, then R2), and its audio plays straight from SGPC at once. "On this day" fetches each earlier year the same way, so it fills in as it's read.
- `align`: a reader opened a past day whose recordings have no timings (the web calls `POST /api/days/<date>/prepare`, which also starts `align.yml` at once while the budgets in D1 allow: 12 runs an hour site-wide, 4 of them per visitor, each spent only on a file being started), or the sweep reached it. The archive writes the day and starts `align.yml` for each recording without timings, or that SGPC won't tell our server about (at most 4 days a run). The marker stays until the timings are merged, a recording SGPC won't tell our server about has been looked for three times, or a day passes. An upload for a past day is merged as it arrives; the open page checks every 30 s and lights the lines without a reload.
- `merge`: the upload endpoint leaves one with each upload; the archive folds it into the past day.
- `text`: backfill; writes the day's text and recordings.
- The nightly sweep (19:00 UTC, 00:30 in Amritsar) queues the next 8 days for aligning and 200 for text, walking back from yesterday to 2002-01-01, and remembers where it stopped.
- A date BaniDB has no Hukamnama for is dropped.
- BaniDB corrected 782 dates in December 2026. Days stored before that (`banidb-corrected.json`) are built again when next opened (`hasWrongText`), or by the archive from `pending/text` markers, 20 a run. `banidb-fixes.json` is only for days when a stretch of a long bani was read, since BaniDB's dates hold whole shabads.

**The day index** (`day_index` in D1, `src/pipeline/day-index.ts`): a row per day, with its verses, its line, Ang, Raag and writer, written each time the poll or the archive looks at that day. Two lists read it and nothing else does: `/api/months/<YYYY-MM>` (the list under the calendar) and `/api/days/<date>/same` (the other days with the same verses). The browser and the app fetch them; the page's HTML never holds them, since it is cached for a day. A row that can't be written is logged and holds nothing up. `backfillIndex` fills it once from the files R2 already had, 300 days an archive run, newest first; to fill it again, delete `sweep/index-next`. A month from years the sweep hasn't reached yet has no list, only its calendar.

**Devices** (`/api/devices`, no accounts): `PUT` registers or updates by Expo push token (`token`, `platform`, `timeZone`, `alertMode` `published`|`at_time`, `alertTime` `HH:MM`, `kathaReady`, `calendarDays`); `DELETE` with `{ token }` unregisters. Zod validation, 2 KB bodies, 30 writes an hour per IP (an IPv6 /64 counts as one; salted hash) in D1. With `calendarDays` on (the default), the morning alert's body opens with the day's Sangrand or Gurpurab from SGPC's Jantri (`calendarTitle` in `src/pipeline/alerts.ts`): one notification, not a second one.

**Secrets.** All optional in `env.ts`; without one its feature logs that it is off. Set with `void secret put NAME`; never commit them.

| Where          | Name                                                | For                                                                           |
| -------------- | --------------------------------------------------- | ----------------------------------------------------------------------------- |
| Void (web app) | `ALIGNER_TOKEN`                                     | accepting align.yml's uploads (otherwise 503)                                 |
| Void           | `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPOSITORY`        | starting align.yml: fine-grained token, Actions: write on `owner/name`        |
| Void           | `PUSH_DRY_RUN`                                      | defaults to on (log, don't send); set `false` in production                   |
| Void           | `EXPO_ACCESS_TOKEN`                                 | only if Expo's enhanced push security is on                                   |
| Void           | `IP_HASH_SALT`                                      | salting the hashed IPs in rate-limit keys (unsalted without it)               |
| GitHub Actions | secret `DH_ALIGNER_TOKEN`, variable `DH_WEB_ORIGIN` | align.yml's upload (same value as `ALIGNER_TOKEN`; the site's origin)         |
| GitHub Actions | secret `BUFFER_API_KEY`                             | posting the day's image to Instagram and Facebook (a Buffer key lasts a year) |
| EAS            | file `GOOGLE_SERVICES_JSON`                         | push alerts on Android (Firebase's `google-services.json`, gitignored)        |

**Locally** (`apps/web`): `pnpm exec void db migrate` once, then `pnpm dev`. Crons run through the printed `/__void/scheduled` curl (`"cron":"*/2 22,23,0,1 * * *"` for the poll, `"*/15 * * * *"` for alerts). Void 1.12 gives a framework-mode (TanStack Start) dev server no queue producer binding, so a local send logs `push queue unbound … not queued: [messages]` instead; POST those messages to `/__void/queue` (`"queue":"push"`) to run the consumer. Deploy binds the queue normally. Put `ALIGNER_TOKEN=…` in `apps/web/.env` to try uploads.

## Looking alike

The website and the app are one product, and look like Kirtan Player's sibling: Mukta Mahee for Gurmukhi, Google Sans for titles (`font-display`), the device's own font for everything else. They have the same Lucide icons (`lucide-react`, `lucide-react-native`; the tab bar uses the system's), the same play buttons, and the same share text, links and Follow icons from `@dh/core` (`share.ts`, `socials.ts`). Share is one tap to the system share sheet, with no menu: a whole day goes as its Page image (`post`) with its text and link (the image alone from a computer), a line or moment as text and a link. The website has a Download button beside it. Change one, change the other.

## Deploying

Everything except the phone apps runs on Cloudflare, deployed with [Void](https://void.cloud/guide/deployment) to our own Cloudflare account. Follow Void's conventions as they are (`crons/`, `queues/`, `void.config.ts`, `void deploy`) and let it create D1, R2, KV and Queues from the code. Don't add other deploy tooling or config; if something doesn't work, solve that one problem when it comes up. The phone apps ship through Expo EAS; the read-along aligner (Python) runs in GitHub Actions, as in kp-mono.

`main` takes no direct pushes (a GitHub ruleset): every change goes through a pull request, and merging it deploys. Every push to `main` deploys `apps/web` from `.github/workflows/deploy.yml` (checks, then `void deploy`, D1 migrations included); it needs the `CLOUDFLARE_API_TOKEN` repo secret. By hand, from `apps/web`: `pnpm exec void deploy`.

Void needs Node `^24.22.0 || >=26.12.0`; `.nvmrc` pins 24.22.3 (`nvm install`).

## Conventions

- **Comments explain why**, often the incident or fact that forced the code (SGPC uploading a day's file again, for example). Keep them accurate when the code under them changes.
- **Rules live in `@dh/core`**. Apps don't re-derive them.
- **Sources are always named.** Every translation carries its BaniDB source key; the UI shows it.
- **Audio timings are only trusted when `timingsMatch()`** says they belong to the file at the URL right now, or, only when the website can't find out which file that is, `lengthMatches()`.
- Imports inside packages use explicit `.ts` extensions; packages export their TypeScript source directly (no build step).

## The Sikh calendar

Sangrand, Masya, Puranmashi, Gurpurabs, Bhagat Sahiban and historical days come from SGPC's own Jantri, the calendar Sri Darbar Sahib keeps (not the original 2003 Nanakshahi calendar, whose Sangrand and most Gurpurabs differ). SGPC posts it on sgpc.net each March as a PDF with no text in it, so each year is copied by hand into `packages/core/jantri/<samvat>.json` as printed: each month's first day and its entries by Nanakshahi day. `@dh/core`'s `jantri.ts` turns them into dates; its test checks every Masya and Puranmashi against the English date the Jantri prints beside it. 557 (2025–26) and 558 (2026–27) are held; SGPC hosts no older ones. Each March: add the new file, import it in `jantri.ts`, run the tests.

## Generated or recorded files — never edit by hand

- `packages/tokens/colors.ts`, `tokens-native.css`: `vp run @dh/tokens#generate` after editing `tokens.css`. When kp-mono's palette changes, copy its `tokens.css` and regenerate.
- `packages/core/fixtures/*`: recorded API responses and probe output. `day-*.json` comes from `scripts/make-fixture.ts`.
- `packages/core/jantri/*.json`: copied from SGPC's Jantri; fix a date only against the PDF.
- `packages/tokens/brand/logo-badge.svg`: the brand mark, ਹ across an open book (two leaves of the Ang); kp-mono's is ਕ in a play button, and the two share only the palette and the gold line. The letter is Mukta Mahee Bold's outline, unaltered; only its top line is split off in gold. `apps/web/public/brand/` holds copies for the site. `social-avatar.svg` is the same mark at 78% on a square, for profile pictures cropped to a circle; its `.png` is the 1080 px render.

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->
