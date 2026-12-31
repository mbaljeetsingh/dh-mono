# Hukamnama: architecture

How it is built as of 3 Dec 2026, checked against the code. `AGENTS.md` is the short version; this is the long one. Where a comment in the code disagrees with the code, the last section says so.

## System context

![Architecture: people, the Cloudflare Worker, GitHub Actions and the sources](architecture.drawio.png)

The PNG carries its draw.io diagram: open `architecture.drawio.png` in draw.io (desktop or app.diagrams.net) to edit it, then export it again as PNG with "Include a copy of my diagram" on.

## Monorepo

Vite+ monorepo (`vp`), pnpm workspaces with a catalog (`pnpm-workspace.yaml`). One lint and format config at the root (`vite.config.ts`). Packages export TypeScript source; there is no build step for them.

| Path                                     | What it is                                                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web` (`@dh/web`)                   | TanStack Start site and everything server-side: pages, `/api` routes, crons, the push queue, D1 schema. One Cloudflare deployment through Void 1.13.1   |
| `apps/mobile` (`@dh/mobile`)             | Expo SDK 58 app (Expo Router, NativeWind v5, MMKV, expo-audio, expo-notifications), React Native 0.88.1, React 19.3.0                                   |
| `packages/core` (`@dh/core`)             | The `Day` contract (Zod), BaniDB to `Day` mapping, SGPC's text to BaniDB's shabads, read-along, Gurmukhi helpers, SGPC URLs, the Jantri. No framework   |
| `packages/tokens` (`@dh/tokens`)         | kp-mono's palette, copied; generates `colors.ts` and `tokens-native.css`                                                                                |
| `packages/share-card` (`@dh/share-card`) | Share-image layout (HTML), the Darbar frame (SVG builders), auto-fit                                                                                    |
| `tools/aligner`                          | Python (uv): read-along timings from SGPC audio, run in GitHub Actions                                                                                  |
| `tools/share-render`                     | Renders a `Day`'s share images to PNG with Playwright/Chromium                                                                                          |
| `.github/workflows/`                     | `align.yml` (align one date and kind, upload, render and upload share images, post to social), `deploy.yml` (every push to main), `backfill-images.yml` |
| `docs/`                                  | PRD, BRD, this architecture and the task list (Markdown); the original blueprint is the link in AGENTS.md                                               |

React is pinned to one version for both apps (`react: 19.3.0` in the catalog), because React Native needs the React it was built against.

## The Day contract

`packages/core/src/day.ts`. One JSON document per date; every surface reads it and nothing else, but for the two lists made from the day index (D1, below).

| Field                             | Meaning                                                                                                                                                                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`                         | Literal `1`. Bump on any breaking change: installed apps read old cached files for a long time                                                                                                                       |
| `date`                            | The Amritsar (IST) calendar date                                                                                                                                                                                     |
| `place`                           | `{ id: "darbar-sahib", name }`                                                                                                                                                                                       |
| `publishedAt`                     | When the poll first saw it, on its own Amritsar date. Not set for backfilled days                                                                                                                                    |
| `shabad`                          | BaniDB shabad id, Ang, Raag, writer, source                                                                                                                                                                          |
| `verses[]`                        | BaniDB verse id, Gurmukhi, larivaar, visraam (word index, `main` or `secondary`), translations `en`, `pa`, `hi`, `es` (each `{ text, source }` with the BaniDB source key), transliterations `en`, `hi`, `ur`, `ipa` |
| `audio.recitation`, `audio.katha` | `url` (SGPC's dated file), `lastModified`, `durationSec`, `lines[]` (`{ verse, start, end }`) for the recitation, `chapters[]` (`{ start, verse?, label? }`) for the Katha                                           |

`timingsMatch()` decides whether timings belong to the file at the URL now. SGPC sometimes uploads a day's file again (15 Jun 2025's file carries 19 Jun), so the tie is `lastModified`, never the date. Only when the website can't find out which file SGPC has (its server has been answered 403 since 30 Dec 2026) does `lengthMatches()` decide instead, by the recording's length, once the player has loaded it.

`@dh/core`'s `sgpcAudioUrl(date, kind)` builds the dated URL: `https://hs.sgpc.net/hukamnamaaudio/SGPCNETddmmyy.mp3` and `https://hs.sgpc.net/kathaaudio/kathaddmmyy.mp3`. `recordingFor(day, kind)` gives any day its recording, stored or not.

## Storage

### R2 (`dh-web-storage`, binding `STORAGE`)

Day files have one writer at a time: `pollHukamnama` for today, `refreshDay` for past days, and `refreshDay` never writes the day `today.json` is on. Everything else leaves its data beside the day.

| Key                                                                   | Written by                                                                                                     | Read by             |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------- |
| `days/<date>.json`                                                    | The poll (today); `refreshDay` (past days: archive cron, first page view, `/prepare`, upload merge)            | Every surface       |
| `today.json`                                                          | The poll only; never moved back to an older day                                                                | Every surface       |
| `timings/<date>/<kind>.json`                                          | `PUT /api/timings/<date>/<kind>` (align.yml)                                                                   | Poll, `refreshDay`  |
| `timings/<date>/<kind>.requested`                                     | `requestAlignments`, once GitHub accepts a dispatch; holds the file and text it was started for, and how often | `requestAlignments` |
| `pending/align/<date>`, `pending/merge/<date>`, `pending/text/<date>` | `/prepare`, the upload endpoint, the sweep, `backfillIndex` (a day held with the wrong shabad)                 | Archive cron        |
| `sweep/align-next`, `sweep/text-next`                                 | The nightly sweep (cursors)                                                                                    | The sweep           |
| `sweep/index-next`                                                    | `backfillIndex` in the archive cron, while it fills the day index (cursor)                                     | Archive cron        |
| `share/<date>/{status,post,line}.png`                                 | Planned. Nothing writes it yet                                                                                 | Nothing yet         |

### D1 (`dh-web-db`, `apps/web/db/schema.ts`)

| Table         | Columns                                                                                                                                                                                                            | Use                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `devices`     | `token` (unique Expo token), `platform`, `time_zone` (IANA), `alert_mode` (`published` \| `at_time`), `alert_time` (`HH:MM`), `katha_ready`, `calendar_days`, `last_hukamnama_date`, `last_katha_date`, timestamps | One row per phone. The last-sent dates let the consumer skip a device already told about a day                                         |
| `rate_limits` | `key`, `window_start`, `count`                                                                                                                                                                                     | Fixed-window counters: device writes per hashed IP, and alignments started from page views. D1 rather than KV because D1 is consistent |
| `day_index`   | `date`, `verses` (BaniDB verse ids, indexed), `line`, `ang`, `raag`, `writer`                                                                                                                                      | One row per day, made from its day file by the poll and `refreshDay`. For `/api/months/<month>` and `/api/days/<date>/same` only       |

Migrations: `db/migrations/20261202113451_nervous_the_hunter.sql`, then `20261204145255_many_alex_power.sql` (drops the unused `calendar_days`), and so on, one per change (`20261223181916_same_carlie_cooper.sql` adds the day index). Change `schema.ts`, then `pnpm exec void db generate`.

### KV

`ISR_CACHE`, created by Void for its page cache. The app code does not use KV.

## The morning pipeline

```mermaid
sequenceDiagram
  autonumber
  participant Poll as crons/poll-hukamnama (2 to 5 min)
  participant BaniDB
  participant SGPC
  participant R2
  participant GH as GitHub align.yml
  participant API as PUT /api/timings
  participant Q as push queue
  participant Alerts as crons/alerts-at-time (15 min)
  participant Expo as Expo Push

  Poll->>SGPC: POST today's Hukamnama (date, Ang, text)
  alt SGPC has today's and it matches BaniDB's shabads
    Poll->>BaniDB: GET the Angs around it, then those shabads
  else SGPC can't say
    Poll->>BaniDB: GET /v2/hukamnamas/today
  end
  Poll->>SGPC: HEAD recitation and Katha (Last-Modified)
  Poll->>R2: merge timings/date/kind.json if url and lastModified match
  Poll->>R2: write days/date.json and today.json (only if changed)
  alt first write on its Amritsar date
    Poll->>Q: "Sri Darbar Sahib Hukamnama" (published, and at_time due in the last 3 h)
  end
  Poll->>GH: workflow_dispatch(date, kind) for each recording without timings, or that SGPC won't say it has
  Poll->>R2: timings/date/kind.requested
  GH->>SGPC: HEAD (today's is waited for, up to 48 min), then download the MP3
  GH->>API: PUT timings (Bearer ALIGNER_TOKEN)
  API->>R2: validate, store timings/date/kind.json
  Note over Poll,R2: the next poll merges it into the day
  alt Katha chapters reach today's day
    Poll->>Q: "Sri Darbar Sahib Katha"
  end
  Alerts->>R2: read today.json
  Alerts->>Q: at_time devices due in this window
  Q->>Expo: one request per 100 devices
  Q->>Expo: receipts 15 minutes later
```

### 1. Poll (`crons/poll-hukamnama.ts`, logic in `src/poll-hukamnama.ts`)

- Schedule: `*/2 22,23,0,1 * * *`, `*/5 2-7 * * *` and `*/15 8-12 * * *` (UTC). That is every 2 minutes from 3:30 to 7:28 AM in Amritsar, then every 5 minutes to 1:25 PM, because the Katha lands hours after the recitation (03:47 UTC on 2 Dec 2026), then every 15 minutes to 6:15 PM as a safety net for timings that come late. About 212 runs a day.
- Each run: SGPC's Hukamnama for the Amritsar date; once it is out, three Angs and its shabads from BaniDB until the day is built from them (later runs see the stored day is already that text; a day SGPC's text matches nothing cleanly asks again each run, then takes BaniDB's), or BaniDB's `/today` while SGPC can't say; two HEADs to SGPC; reads any uploaded timings, builds the `Day`, and writes `days/<date>.json` and `today.json` only when something changed. An unreachable recording never stops the text being published.
- `publishedAt` is set the first time the day is seen on its own Amritsar date, and kept after that.
- `firstPublished` (no stored day before this run) queues "Sri Darbar Sahib Hukamnama". `kathaReady` (Katha chapters arrived this run, on the day's own date) queues "Sri Darbar Sahib Katha".
- For today's recordings without timings it starts align.yml, one dispatch per kind. A failed dispatch is retried next poll. A run that leaves no timings is tried again an hour later, three times in all; a new file (by `lastModified`) or corrected text starts the count afresh.
- When SGPC won't tell our server whether a recording is there (`unanswered`; it has answered it 403 since 30 Dec 2026), align.yml is started to look for itself: today's every hour until there are timings, the Katha's from 08:45 IST; a past day's three times in all.

### 2. Aligner (`.github/workflows/align.yml`, `tools/aligner`)

- `workflow_dispatch` with `date` and `kind` (`recitation`, `katha`, or `both` by hand). Runs on `ubuntu-latest`, 80-minute timeout, one concurrent run per date and kind.
- Steps: install ffmpeg and the Python package; check SGPC has the file (older dates may lack one kind; a run for one of today's recordings waits for it, up to 48 minutes); fetch the day from the site (`scripts/day.ts`, `$DH_WEB_ORIGIN/api/days/<date>`, so the timings are made from the day's own text); align (`uv run align`); validate (`scripts/validate.ts`); PUT each kind to `$DH_WEB_ORIGIN/api/timings/<date>/<kind>`; install Chromium and render share images; upload everything as a run artifact.
- Model: [karansea/indicconformer-stt-pa-ctc-shabad-preview](https://huggingface.co/karansea/indicconformer-stt-pa-ctc-shabad-preview), int8 ONNX, 184 MB, CPU, cached between runs. A port of kp-mono's aligner with a CTC forced alignment, a Katha quote spotter and the reader's spoken forms.
- Cost noted in the workflow: about 2 minutes for the recitation, about 5 for the Katha, on the 4-vCPU runner.

### 3. Upload (`PUT /api/timings/<date>/<kind>`, `src/pipeline/timings-upload.ts`)

- Bearer `ALIGNER_TOKEN`, compared by SHA-256 digest. 503 if no token is configured; 512 KB body limit.
- `timingsProblems` checks: the schema, the URL is SGPC's dated file for that date and kind, `lastModified` present, recitation lines sorted and not overlapping (`verseAt` is a binary search), Katha chapters in order with a verse or label.
- Stores `timings/<date>/<kind>.json` and a `pending/merge/<date>` marker. For a past day it also merges at once (`mergePastDay`).

### 4. Merge (`mergeTimings`, `src/pipeline/timings.ts`)

When SGPC won't tell our server which file it has, and the day has none stored or an older one without timings, the file the upload names becomes the day's (`audioFor` in `src/poll-hukamnama.ts`).

Outcomes: `merged`, `current`, `waiting` (the day has no recording of that kind yet), `stale` (made from another upload of the file, never merged), `invalid` (names verses the day lacks).

### 5. Alerts (`src/pipeline/alerts.ts`)

- One rule, `dueNow`, over the devices not yet told about today's day. The poll runs it when it publishes the day (retried each poll until `alerts/<date>/hukamnama` records it was queued), and `crons/alerts-at-time.ts` every 15 minutes (`*/15 * * * *`), which also clears old rate-limit rows.
- Each device has one moment a day (`alertMoment`) and is sent in the half hour after it (`SEND_WITHIN_MIN = 30`), if it had registered by then (`created_at`): turning alerts on in the afternoon, or off and on, brings nothing until the next moment.
- `published` devices: the moment is publication.
- `at_time` devices: their time, if it came after publication and the day isn't yesterday's by then both in Amritsar and on the phone (`heldFor`); publication, if their time came before it and was held for it or came in the 3 hours before it (`LATE_GRACE_MIN = 180`). So yesterday's is never sent as today's. DST is handled by the zone's own rules (`lastTime`).
- A day out after 07:00 IST (`publishedLate`) opens the body of the alerts sent in its first half hour with "Out later than usual".
- Body: the Rahao line, or Raag and Ang when there is none. Katha: "Follow today's Katha verse by verse: <Raag>, Ang <n>."
- One queue message holds up to 100 device ids (Expo's per-request limit).

### 6. Push (`queues/push.ts`, `src/pipeline/push.ts`)

- Batch 10, concurrency 1 (so a device queued by both producers is marked by the first message before the second checks it), 5 retries, 60 s retry delay.
- Marks a device told only after Expo takes its message: a send cut short is sent again (at worst a second ring, never a lost alert). A rate-limited, credentials or missing ticket leaves the device unmarked and the message is retried; other ticket errors are marked told.
- Skips devices already told about that day or a later one (`last_*_date`, which only moves forward). Sends one Expo request per message with `data: { url: "/<date>", date, alert }`.
- Deletes tokens Expo calls `DeviceNotRegistered` in a ticket, or in a receipt checked 15 minutes later (a delayed `receipts` message).
- 429 and 5xx from Expo come back as a retry with `retry-after`.
- `PUSH_DRY_RUN` defaults to true: it logs a warning and marks devices as sent, without calling Expo.

## Past days and the archive

`src/pipeline/archive.ts`, run by `crons/archive.ts` every 10 minutes.

- Any date from 2002-01-01 (`ARCHIVE_START`) to the newest day opens. A page view or `GET /api/days/<date>` builds a past day nobody has opened with `refreshDay` (BaniDB, two HEADs, R2), so its audio plays from SGPC at once.
- Markers under `pending/` are worked in the order `align` (at most 8 a run), `merge`, `text`, newest dates first, 20 days a run. A date that fails is logged and skipped; its marker goes after a day. Asking again keeps a marker's first time.
  - `align`: build the day and start align.yml for recordings without timings, or that SGPC won't tell our server about, at most 4 days a run. The marker stays until all the day's recordings are timed (one SGPC won't tell our server about: timed, or looked for three times), or 24 hours pass.
  - `merge`: fold an upload into the past day.
  - `text`: write the day's text and recordings.
- `POST /api/days/<date>/prepare` (the web calls it when a reader opens a past day without timings): marks `pending/align/<date>` and, while the site-wide budget of 12 an hour in D1 allows, starts align.yml at once. Returns 202.
- Each run also fills the day index from the files R2 already had, 300 days at a time, newest first, until it reaches `ARCHIVE_START` (`backfillIndex`).
- The nightly sweep (the archive run in 19:00–19:09 UTC, 00:30 in Amritsar) queues the next 8 days for aligning and 200 for text, walking back from yesterday, and stores its cursors.
- A date BaniDB has no Hukamnama for is dropped.
- The web page checks every 30 s for new timings on a past day and lights the lines without a reload.

## API routes (`apps/web/src/routes/api/`)

| Route                                 | Method      | What it does                                                                                              |
| ------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------- |
| `/api/days/<date>`, `/api/days/today` | GET         | The `Day` as JSON. `cache-control` 60 s for today, 600 s for a past day; CORS `*`. 404 if BaniDB has none |
| `/api/days/<date>/prepare`            | POST        | Queue a past day for aligning; start now within budget                                                    |
| `/api/days/<date>/same`               | GET         | The other dates with the same verses, newest first, from the day index                                    |
| `/api/months/<YYYY-MM>`               | GET         | The month's days (line, Ang, Raag, writer), newest first, from the day index                              |
| `/api/timings/<date>/<kind>`          | PUT         | The aligner's upload                                                                                      |
| `/api/devices`                        | PUT, DELETE | Register or update a device; unregister by `{ token }`                                                    |

### Devices API (`src/pipeline/devices.ts`)

- PUT body (strict Zod): `token` (`ExponentPushToken[...]` only), `platform` (`ios` \| `android`), `timeZone` (valid IANA), `alertMode`, `alertTime` (`HH:MM`, required for `at_time`), `kathaReady`, `calendarDays` (both default true).
- 2 KB body limit; 30 writes an hour per client IP, hashed, never stored raw.
- No accounts: the token is the only handle, and only that phone knows it.

## Web app (`apps/web`)

- TanStack Start with Void on Cloudflare Workers. Tailwind 4 and shadcn on Base UI (`components.json`). Mukta Mahee for Gurmukhi, Google Sans for titles, the reader's own system font for the rest, as in the app.
- Routes: `/` (newest day), `/$date`, and the API routes above. `routeTree.gen.ts` is generated.
- Caching (`void.config.ts`): `revalidate` 60 s for `/`, a day for everything else (today's dated page sets its own, shorter). `/2026-12-01` is prerendered.
- `src/days.server.ts` is the only way pages and `/api/days` get a `Day`: R2, then a past day built on first view, then the fixtures while R2 is empty. It also HEADs SGPC's files (`checkRecordings`), since SGPC sends no CORS headers. Pages call it through the server functions in `src/days.ts`; the `.server` name keeps its code (and `void/db`, which has no browser version) out of what readers download.
- The calendar's list and "This Hukamnama on other days" are fetched by the browser (`src/lib/use-list.ts`), never put in the HTML: a past day's page is cached for a day.
- Reading settings never touch a cookie (a cookie would bypass Void's cache). The server renders every view and translation; a `<head>` script writes the reader's choices from localStorage onto `<html>` before first paint (`src/lib/settings.ts`).
- `src/lib/`: `player.ts` (one `<audio>`, Media Session), `recording.ts` (play, and light only when Last-Modified matches; if SGPC won't say, `player.ts` goes by the length), `katha-places.ts` (where a Katha was left), `timeline.ts` (deep links, `?t=`, `?line=`, `audio=katha`, are `@dh/core`'s), `stores.ts` (store URLs, empty until listings are live).
- Dev: `pnpm dev` serves https://hukamnama.localhost through portless. Crons are triggered by a printed `curl` to `/__void/scheduled`. In dev, Void gives a framework-mode server no queue producer, so sends are logged; POST them to `/__void/queue` to run the consumer.

## Mobile app (`apps/mobile`)

- Expo SDK 58 (`expo ~58.1.0`), Expo Router with typed routes, React Compiler on, NativeWind v5 (`src/global.css` imports `@dh/tokens/tokens-native.css`), React Native Reusables copies in `src/components/ui`, MMKV, Zustand, expo-audio with background playback.
- Name "Hukamnama", slug `hukamnama`, scheme `hukamnama`, bundle and package `com.beejaysoft.hukamnama`, EAS owner `beejaysoft`. `ios/` and `android/` are generated by prebuild.
- Routes (`src/app/`): `(tabs)/index` (Today), `(tabs)/calendar`, `(tabs)/random`, `(tabs)/saved`, `day/[date]`, `line/[verse]` (sheet), `now-playing`, `settings`, `welcome` (first run). Screen bodies live in `src/screens/`.
- Days: `src/utils/days.ts` fetches `/api/days/<date>` and `/api/days/today` from https://hukamnama.app, or `EXPO_PUBLIC_API_ORIGIN`, or in a dev build the Developer setting. Every day fetched is kept in MMKV; until then the fixtures stand in. The calendar's list and a Hukamnama's other days (`src/hooks/use-site-list.ts`) are kept there too, and asked for each time their screen comes to the front.
- Audio: `src/audio/` holds the one player (expo-audio driver and the store instance) and the downloads of saved days' recordings (`utils/downloads.ts` holds their rules; a kept file plays from the phone, checked against the Last-Modified kept with it). `listened.ts` keeps where each Katha was left (the rules are `@dh/core`'s `katha-place.ts`) and the newest Hukamnama heard, after which the idle player offers a Katha to carry on. Lines light only when `timingsMatch`. `scripts/serve-audio.ts` serves saved copies for testing past days.
- Random calls BaniDB `/v2/random` directly and maps it through `dayFromBaniDb`.
- Alerts: `src/hooks/use-alerts.ts` and `src/utils/alerts.ts` add expo-notifications, a Settings → Alerts section (when published, or at a time in 15-minute steps; Katha is ready), registration with `PUT /api/devices` whenever choices, token or time zone change, and a tap handler that opens Today or that day. The system prompt appears only when the person turns alerts on.
- Builds: `eas.json` has `development` (dev client, simulator), `preview` (internal) and `production` (store, auto-increment, Android submit to the internal track as a draft). The app needs a dev build: MMKV is native, so Expo Go cannot run it.

## Share images

- Layout: `packages/share-card` builds one self-contained HTML page per format: `status` 1080×1920, `post` 1080×1350, `line` 1080×1080. The Darbar frame (thin amber rule, small rosette corners, lotus divider) is our own SVG. Always light.
- Rendering: `tools/share-render/render.ts` opens each page in Chromium (Playwright, `chromium-headless-shell`) and writes PNGs. It runs at the end of every align.yml run.
- Why Chromium: Satori 0.32 (the last version that runs in a Worker) misplaces sihari and fails pairin; Satori 0.64 shapes correctly but its HarfBuzz cannot load in a Worker. Details in `packages/share-card/README.md`.
- align.yml PUTs today's PNGs to `/api/share/<date>/<format>` (R2 `share/<date>/`) and posts the day to Instagram and Facebook through Buffer (`post-social.ts`).

## Secrets and settings

All server values are optional (`apps/web/env.ts`); without one, its feature logs that it is off.

| Where          | Name                                                | For                                                     | Set                           |
| -------------- | --------------------------------------------------- | ------------------------------------------------------- | ----------------------------- |
| Void           | `ALIGNER_TOKEN`                                     | Accepting align.yml's uploads (503 otherwise)           | Yes                           |
| Void           | `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPOSITORY`        | Starting align.yml (fine-grained token, Actions: write) | Yes (`mbaljeetsingh/dh-mono`) |
| Void           | `PUSH_DRY_RUN`                                      | Defaults to on; set `false` in production               | `false`                       |
| Void           | `EXPO_ACCESS_TOKEN`                                 | Only if Expo's enhanced push security is on             | Not set                       |
| GitHub Actions | secret `DH_ALIGNER_TOKEN`, variable `DH_WEB_ORIGIN` | align.yml's upload                                      | Yes                           |

## Deployment

- `void deploy` from `apps/web` to the owner's Cloudflare account. Void infers D1, R2, KV and the queue from the code and records them in `void.lock.json` (committed): Worker `dh-web`, D1 `dh-web-db`, R2 `dh-web-storage`, KV `ISR_CACHE`, queue `dh-web-push`, custom domains `hukamnama.app` and `www.hukamnama.app`, compatibility date 2026-02-24.
- Every push to `main` deploys from `.github/workflows/deploy.yml`, D1 migrations included (the `--skip-migrations` problem was fixed in Void 1.13.1).
- Node `^24.22.0 || >=26.12.0` for Void; `.nvmrc` pins 24.22.3.
- Phone apps: Expo EAS (project `@beejaysoft/hukamnama`). iOS on TestFlight; not yet submitted to the stores.
- Aligner: GitHub Actions in the public repo `mbaljeetsingh/dh-mono` (Actions minutes are free).
- Before every push: `vp run ready` (check and test).
