# Hukamnama: business requirements

Status: draft, 3 Dec 2026. Hukamnama (hukamnama.app, `com.beejaysoft.hukamnama`, EAS owner `beejaysoft`). Sources: the code, `AGENTS.md`, and the blueprint (`docs/blueprint.html`, v4, 1 Dec 2026).

## Why this exists

The daily Hukamnama from Sri Darbar Sahib is already on many websites and apps. Reading it is a solved problem. Four things are not, and Hukamnama exists for them:

1. **Read-along with the Hukamnama's own audio.** Each line is lit as it is read in that day's SGPC recitation. The blueprint's first test (1 Dec 2026) found all 18 lines, in order, in 8 seconds of model time on a laptop CPU.
2. **Katha followed line by line.** The hour of Katha gets a chapter for each place the Giani quotes a line, and the screen shows the line being explained. The same test found 37 quotes in that day's 60-minute Katha.
3. **An alert the moment it is published,** or at the reader's own Amrit Vela, worked out in their time zone.
4. **A WhatsApp Status image worth sharing.** Most people meet the Hukamnama as a forwarded image. Ours is our own artwork (the Darbar frame), always light, and correctly shaped Gurmukhi.

Everything else follows the rule in `AGENTS.md`: **don't rebuild what already works.**

## Positioning

From the blueprint's comparison table (checked 1 Dec 2026):

| Feature                                   | SikhNet   | HukamnamaSahib.com | Hukamnama                     |
| ----------------------------------------- | --------- | ------------------ | ----------------------------- |
| Today's Hukamnama with translations       | Yes       | Yes                | Yes                           |
| Visraam, text size, dark mode             | Size only | Dark mode          | Yes                           |
| Recitation and Katha with background play | Download  | Unclear            | Yes                           |
| Read-along                                | No        | No                 | Yes                           |
| Katha "now explaining" and chapters       | No        | No                 | Yes                           |
| Push when published or at my time         | No        | Yes (app)          | Server ready; app in progress |
| Share image                               | No        | Image              | Built, not yet delivered      |
| Archive by date since 2002                | Yes       | Yes                | Yes                           |
| Sikh calendar                             | No        | Sangrand           | Yes, from SGPC's Jantri       |
| Random Hukamnama (Vaak)                   | No        | No                 | Yes                           |

- **SikhNet** has the archive, several translations and downloads. It has no read-along or alerts.
- **HukamnamaSahib.com** has alerts in its app, a Punjabi viakhya, and the most-forwarded images. Those images carry its own logo, frame and © line. We take the format (portrait, full shabad, viakhya, date and Ang), not the artwork.
- **Kirtan Player** (kp-mono) is our own app for live Kirtan and recordings. Hukamnama shares its palette (`@dh/tokens`, copied from kp-mono), its stack and its aligner model, so the two look like one family. Live Kirtan stays there.

## Rights and sources

Every source is named in the product. No Gurdwara's name is used as the app's name, so it never looks official.

| What                                                             | Source                                                                                                                              | How we use it                                                                                                                                                                            | Notes                                                                                                                     |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Hukamnama text, translations, transliteration, visraam, larivaar | BaniDB (Khalis Foundation) `/v2/hukamnamas`                                                                                         | Fetched by the server and saved as one `Day` file per date in R2. Each translation carries its BaniDB source key, and the UI names it                                                    | Credit Khalis Foundation. Rate limits not yet asked about. A few dates have no Hukamnama at the source; those are dropped |
| Random shabad (Vaak)                                             | BaniDB `/v2/random`                                                                                                                 | Fetched by the app directly                                                                                                                                                              | The one exception to "only the server talks to BaniDB"                                                                    |
| Recitation and Katha audio                                       | SGPC, dated files: `hukamnamaaudio/SGPCNETddmmyy.mp3` (back to at least 2018), `kathaaudio/kathaddmmyy.mp3` (back to at least 2015) | **Streamed from SGPC, never stored.** The server only sends HEAD requests for `Last-Modified`. The aligner downloads a file in GitHub Actions to make timings and keeps only the timings | SGPC sometimes uploads a day's file again, so timings are tied to the file's `lastModified`, never to the date            |
| Sangrand, Masya, Puranmashi, Gurpurabs                           | SGPC's Jantri (the calendar Sri Darbar Sahib keeps)                                                                                 | Copied by hand into `packages/core/jantri/<samvat>.json` each March; 557 and 558 held                                                                                                    | Not the original 2003 Nanakshahi calendar, whose dates differ. The PDF has no text, so each year is typed in and tested   |
| Gurmukhi font                                                    | Mukta Mahee (OFL)                                                                                                                   | Web, app and share images                                                                                                                                                                |                                                                                                                           |
| Ornament                                                         | Our own SVG (`docs/frames.html`)                                                                                                    | Share images only                                                                                                                                                                        | Never stock art                                                                                                           |

**Why we don't keep audio.** Keeping copies for an archive or a podcast is redistribution, and there has been a public dispute about rebroadcasting SGPC's Hukamnama audio (Tribune India, cited in the blueprint). When the blueprint was written, SGPC overwrote one file each day, so past read-along seemed to need stored copies. The dated files make that unnecessary: past days play and get read-along straight from SGPC.

## Costs

Everything server-side is one Cloudflare deployment (Void), plus GitHub Actions for the aligner, plus Expo for the apps. No figures below are measured bills; there are none yet.

| Item               | What drives it                                                                                                                                                                                         | Known so far                                                                                                                                                                                                                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cloudflare Workers | Page views (server-rendered, cached by Void: `/` for 60 s, other paths for an hour), API calls, and cron firings: about 192 poll runs, 144 archive runs and 96 alert runs a day, from the cron strings | Free or Paid plan not decided. The owner's note puts Paid at $5/month; check whether SSR fits the free plan's CPU limit                                                                                                                                                                                                                                      |
| R2                 | One small JSON file per day (about 9,000 dated days since 2002 at most), timings, markers                                                                                                              | Small. No audio is stored. ("About 9,000 dated" Hukamnamas is the blueprint's figure)                                                                                                                                                                                                                                                                        |
| D1                 | Devices, rate-limit counters, `calendar_days`                                                                                                                                                          | Small                                                                                                                                                                                                                                                                                                                                                        |
| Queues             | One message per 100 devices per alert, plus a receipts check 15 minutes later                                                                                                                          | Grows with devices                                                                                                                                                                                                                                                                                                                                           |
| KV                 | Void's ISR cache (`ISR_CACHE`)                                                                                                                                                                         | Created by Void                                                                                                                                                                                                                                                                                                                                              |
| GitHub Actions     | align.yml, one run per recording: today's two, up to 8 past days (16 runs) from each nightly sweep, past days readers open (up to 12 starts an hour site-wide, 4 days per archive run)                 | align.yml's own notes give about 2 minutes for a recitation and about 5 for a Katha, on a 4-vCPU runner, before setup. Every run also installs ffmpeg and Chromium and renders share images, past days included. The repo is private, so minutes beyond the plan's allowance are billed. The nightly sweep alone is roughly 8 × 7 = 56 model-minutes a night |
| Expo EAS           | Builds (development, preview, production profiles in `eas.json`) and push through Expo's service                                                                                                       | Plan not chosen; not recorded in the repo                                                                                                                                                                                                                                                                                                                    |
| Store fees         | Apple Developer Program, Google Play developer account                                                                                                                                                 | Check current fees; not recorded in the repo                                                                                                                                                                                                                                                                                                                 |
| Domain             | hukamnama.app                                                                                                                                                                                          | Held and live (custom domains on the Worker); cost not recorded                                                                                                                                                                                                                                                                                              |

## Business goals

| Goal                                                          | How we will know                                                                                                                                |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Be the place people go for the day's Hukamnama with its audio | Devices signed up for alerts; store installs and ratings once live                                                                              |
| Make read-along dependable every morning                      | Today's recitation timings merged each day; Katha chapters the same day                                                                         |
| Be shared                                                     | Status images actually used (no measure yet; see open questions)                                                                                |
| Cost little to run as it grows                                | The design serves the same files to everyone from R2 and the cache: the server does the same work for ten users or a million, apart from pushes |

## What changed since the blueprint

The blueprint (v4, 1 Dec 2026) is the original plan. The code and `AGENTS.md` have moved on:

| Blueprint                                                                        | Now                                                                                         | Why                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Named "Hukam", `hukam.app`                                                       | **Hukamnama**, `hukamnama.app`, `com.beejaysoft.hukamnama`                                  | Owner's choice (commits 2f5e0ea, 00884be, e50fcbd) |
| Share images by Satori in a Worker                                               | **Chromium** in GitHub Actions (`tools/share-render`)                                       | Satori's Worker build mis-shapes Gurmukhi          |
| A plain ruled margin on the app and images                                       | **No border** on web and app; the **Darbar frame** on share images only                     | Ornament belongs where the image is shared         |
| SGPC overwrites one MP3 a day; read-along for today only, or ask to store copies | **Dated files** at SGPC; every day since 2015/2018 plays and can be aligned, nothing stored | Found in Dec 2026 (commit e844f85)                 |
| `workers/poll`, `workers/push` as separate Workers                               | `crons/` and `queues/` inside `apps/web`                                                    | Void's convention: one deployment                  |
| Packages `api`, `playback`, `ui`, `cli`, `mcp`                                   | Only `core`, `tokens`, `share-card`; the aligner is in `tools/`                             | A package only when a second app needs it          |
| A prerendered page per date                                                      | Server-rendered on Workers, cached by Void                                                  | Any date since 2002 opens on first view            |
| Poll every 2 min, 3:30–8:00 AM IST                                               | Every 2 min 22:00–01:58 UTC, then every 5 min to 07:55 UTC                                  | The Katha lands hours after the recitation         |
| Footer `hukam.app/1-12` and a QR code                                            | The handle `@dailyhukamnama`                                                                | Open question: switch to `hukamnama.app`           |
| Page view, Katha chapters, On this day in v1.1                                   | Built now                                                                                   |                                                    |

## Privacy and data

No accounts and no analytics. This is the input for Apple's privacy labels and Play's data-safety form.

| Data                                                                                       | Leaves the phone?                 | Where it goes                                               | Why                                                                                              |
| ------------------------------------------------------------------------------------------ | --------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Expo push token, platform, IANA time zone, alert mode and time, Katha and calendar choices | Yes, only if alerts are turned on | D1 `devices`, through `PUT /api/devices`                    | To send alerts at the right local time. Removed on `DELETE`, or when Expo reports the token dead |
| Client IP                                                                                  | Seen by the server                | Hashed for the `rate_limits` key, never stored raw          | 30 device writes an hour per IP                                                                  |
| Saved Hukamnamas and lines, notes                                                          | No                                | MMKV on the phone                                           |                                                                                                  |
| Reading settings                                                                           | No                                | MMKV on the phone; localStorage on the web (never a cookie) |                                                                                                  |
| Days fetched                                                                               | Not personal                      | Cached in MMKV                                              | Offline reading of days already opened                                                           |
| Audio                                                                                      | Streamed from SGPC directly       |                                                             | SGPC sees the listener's request, as with any stream                                             |

## Operations

The recurring human work:

- **Each March:** add SGPC's new Jantri as `packages/core/jantri/<samvat>.json`, import it in `jantri.ts`, run the tests.
- **Before real pushes:** watch one morning's dry-run alert in the logs, then set `PUSH_DRY_RUN=false`.
- **Secrets:** `ALIGNER_TOKEN`, `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPOSITORY` in Void; `DH_ALIGNER_TOKEN` and `DH_WEB_ORIGIN` in the GitHub repo. `DH_ALIGNER_TOKEN` must equal `ALIGNER_TOKEN`; the dispatch token is fine-grained and will need renewing when it expires.
- **Deploying:** `void deploy --skip-migrations` until the Void bug is fixed; run D1 migrations separately.
- **Mornings:** a missing read-along is visible in the poll's logs (`timings` outcomes) and in align.yml's runs.

## Constraints

- **No sign-in in v1.** A device is its Expo push token and its alert choices. Saved items stay on the phone.
- **One file per day is the contract.** Every surface reads `Day` and nothing else.
- **Light by default, dark as one switch.** Share images always light; Now Playing always dark.
- **Ornament on share images only.** The web and the app show no border.
- **Share images drawn by Chromium, not Satori.** Satori's Worker-capable build mis-shapes Gurmukhi (sihari, pairin); the build that shapes it right cannot run in a Worker. The test is in `packages/share-card/README.md`.
- **Cloudflare through Void only.** No other deploy tooling. The phone apps ship through Expo EAS; the aligner runs in GitHub Actions.
- **Read-along only when it matches.** Lines light only when the file at the URL is the one the timings were made from.
- **Node** `^24.22.0 || >=26.12.0` for Void; `.nvmrc` pins 24.22.3.

## Risks

| Risk                                                   | Effect                                                                                                           | What we do                                                                                                     |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| SGPC changes its file paths or stops the dated archive | Audio and read-along stop                                                                                        | Streaming only, so nothing breaks in storage. The poll keeps writing text if audio is unreachable              |
| SGPC uploads a day's file again                        | Old timings would light the wrong lines                                                                          | Timings are tied to `lastModified`; a new file is aligned again                                                |
| SGPC objects to streaming                              | Audio has to go                                                                                                  | No copies are kept. Open question: ask permission first                                                        |
| BaniDB is down or rate-limits us                       | No new day, past days don't build                                                                                | One request per poll; past days are built once and kept in R2                                                  |
| BaniDB text errors (e.g. tippi typed before aunkar)    | Broken clusters in images                                                                                        | `normalizeText` in share-card reorders the marks                                                               |
| GitHub Actions minutes on a private repo               | Cost grows with the sweep and with readers opening past days                                                     | 12 starts an hour site-wide; 4 days per archive run; 8 days a night. Consider a public repo or a smaller sweep |
| Push left as a dry run                                 | No one gets alerts                                                                                               | `PUSH_DRY_RUN` logs a warning on every send; turn it off after one checked morning                             |
| A Void bug                                             | `void deploy` works only with `--skip-migrations` (the D1 migration step removes `.wrangler/deploy/config.json`) | Report it; migrate D1 separately until fixed                                                                   |
| Store review                                           | Delay to launch                                                                                                  | Not yet submitted                                                                                              |
| Misplaced trust in automatic alignment                 | A line lit at the wrong moment                                                                                   | Only matched timings light; the aligner's output is validated before it is stored                              |

## Open questions

- Evening (Sandhia) Hukamnama: wanted, and from what source?
- Ask SGPC for permission now, even though nothing is stored?
- Katha transcript: out of v1?
- Workers Free or Paid? Does server rendering fit the free CPU limit?
- GitHub Actions: stay private and pay for minutes, make the repo public, or slow the sweep?
- Share-image handle: `@dailyhukamnama` or `hukamnama.app`? Are those social accounts held?
- Create a GitHub organisation (`dailyhukamnama` was free)?
- BaniDB: ask Khalis Foundation about rate limits and credit wording.
