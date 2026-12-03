# Hukamnama: product requirements

Status: draft, 3 Dec 2026. Sources: the code, `AGENTS.md`, and the blueprint (`docs/blueprint.html`, v4, 1 Dec 2026). Where the blueprint and the code disagree, this document follows the code and says what changed.

## The problem

Most people meet the daily Hukamnama from Sri Darbar Sahib as an image forwarded on WhatsApp, or as text on a website. The recitation and the Katha that go with it are published by SGPC as plain MP3 files. Nobody joins the three up:

- You can read the Hukamnama, or listen to it, but not follow the line being read.
- The Katha is an hour long. There is no way to see which line the Giani is explaining, or to jump to it.
- There is no reliable alert the moment the Hukamnama is out, or at a time you choose.
- The images people share are someone else's artwork, with their logo and frame.

## Who it is for

| Who                                         | What they want                                                                                       |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Sangat who read the Hukamnama every morning | Today's Hukamnama as it sits on the Ang, with translations they trust, early, without hunting for it |
| People who listen more than they read       | The recitation and Katha in the background, with the screen off                                      |
| People who share it                         | A clean image for WhatsApp Status, and a link to a moment in the audio                               |
| People looking up a date                    | The Hukamnama on a wedding, a birthday, a remembrance: any day since 2002                            |

## Goals

1. Read-along: every line lit as it is read in the Hukamnama's own recitation.
2. Katha you can follow: the line being explained, and a list of where each line is explained.
3. An alert when the Hukamnama is published, or at the reader's own time.
4. A WhatsApp Status image worth sharing, drawn by us, always light.
5. One source of truth per day (`Day`, `packages/core/src/day.ts`) behind every surface: iOS, Android and web.

## Non-goals

These are left out on purpose. The rule (from `AGENTS.md`): don't rebuild what already works.

- Live Kirtan and Darbar Sahib recordings. They belong to Kirtan Player (kp-mono).
- Gurdwara screens. Gurdwaras already have them.
- General Gurbani search. Done well elsewhere.
- Sign-in, accounts or sync in v1. Everything saved stays on the phone.
- Keeping copies of SGPC audio. We stream from SGPC (see the BRD).
- AI explanations. The Katha is the explanation.
- An automatic Katha transcript (the blueprint's test found the quality isn't there).
- Hukamnamas from the Five Takhts (no machine-readable source).

## v1 (the MVP)

Status as of 3 Dec 2026: **built** means in the code on `main`; **in progress** means uncommitted work; **not built** means nothing in the code yet.

| Feature                             | Done means                                                                                                                                                                      | Status                                                                                                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Today's Hukamnama                   | The day's shabad from BaniDB, Gurmukhi with English and Punjabi translations, transliteration, Ang, Raag and writer; each translation names its source                          | Built, web and mobile                                                                                                                                            |
| Reading settings                    | English and Punjabi translation, Hindi and English transliteration, shabad info, larivaar, visraam marks and text size; Lines or Page layout; light by default, one Dark switch | Built, web and mobile                                                                                                                                            |
| Recitation and Katha playback       | Streams SGPC's dated file for the day; plays in the background and on the lock screen (expo-audio; Media Session on web); one player above the tabs                             | Built                                                                                                                                                            |
| Read-along (recitation)             | The current line lit as it is read, only when the file's `lastModified` matches the timings (`timingsMatch`)                                                                    | Built; aligner runs end to end (27 Oct 2026 recitation timings merged)                                                                                           |
| Katha chapters and "now explaining" | The line the Giani is explaining, and the chapter list                                                                                                                          | Built in both apps (the blueprint had this as v1.1)                                                                                                              |
| Push alerts                         | "Today's Hukamnama is here" (the Rahao line as the body) when published, or at the reader's time in 15-minute steps; "Katha is ready" if asked for; tapping opens the day       | Server built and deployed (pushes are a dry run). Mobile sign-up in progress                                                                                     |
| WhatsApp Status image               | Status 9:16, Post 4:5 and Line 1:1 PNGs, Darbar frame, always light, offered in the share menu                                                                                  | Layout and Chromium render built; PNGs kept only as an Actions artifact; both apps show "coming soon" (`shareImagesReady = false`, `STATUS_IMAGE_READY = false`) |
| Share text and link                 | Text with the link last; links to a line or a second (`?line=`, `?t=`, `audio=katha`)                                                                                           | Built on web; mobile shares text and links but does not open them                                                                                                |
| A page per date                     | Any date from 2002-01-01 to the newest day opens, with its audio from SGPC                                                                                                      | Built (web `/YYYY-MM-DD`, app `day/[date]`)                                                                                                                      |
| Past-day read-along                 | Opening a past day starts the aligner; lines light when timings arrive, without a reload                                                                                        | Built on web; not yet on mobile                                                                                                                                  |
| Vaak                                | A random shabad from BaniDB `/v2/random`                                                                                                                                        | Built on mobile                                                                                                                                                  |
| Saved                               | Whole Hukamnamas and single lines with a short note, on the phone only                                                                                                          | Built on mobile                                                                                                                                                  |
| Calendar                            | Month view, SGPC Jantri dates (Sangrand, Masya, Puranmashi, Gurpurabs) marked; any date opens                                                                                   | Built, web and mobile (Jantri 557 and 558)                                                                                                                       |
| First run                           | Welcome, reading preferences, alert time, then the system prompt                                                                                                                | Not built                                                                                                                                                        |
| Offline                             | Last 30 days of text on the phone; today's audio downloaded on Wi-Fi                                                                                                            | Not built. Days already opened are kept in MMKV                                                                                                                  |

### Changes from the blueprint's MVP

- **Page view, Katha chapters and On this day** were planned for v1.1. They are built.
- **Speed, sleep timer and offline download** were in the blueprint's MVP column. None is built.
- **The app banner on iPhone Safari** was dropped (commit 7b29c99). The web shows store badges instead, greyed out until the listings are live.

## Second wave

| Feature                         | Done means                                                                                                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Widgets (iOS and Android)       | The Rahao line on the home screen, refreshed when the Hukamnama arrives                                                                                                     |
| Sangrand and Gurpurab alerts    | A note on the morning of each Jantri date, for devices with `calendarDays` on. The D1 table `calendar_days` and the device flag exist; nothing fills or sends them          |
| My days                         | A reader's own dates (wedding, birthday, remembrance), with that day's Hukamnama each year                                                                                  |
| Sangrand page                   | The month's Barah Maha pauri beside the day's Hukamnama                                                                                                                     |
| Gurdwara TV screen              | The single-line view, sized for a hall screen. The blueprint marked this "skip", since Gurdwaras have screens; it is listed here as the owner asked. Decide before building |
| Embed                           | One script tag for Gurdwara websites                                                                                                                                        |
| Search by Ang and first letters | Planned v1.1 in the blueprint                                                                                                                                               |

Later, if at all: CLI and MCP server, RSS and llms.txt, Gurpurab collections, optional sign-in shared with Kirtan Player.

## Screens

The app has four tabs (Today, Calendar, Vaak, Saved) and one player above them (`apps/mobile/src/app/(tabs)/`). The web has the same parts on one page per date.

### Today

The Ang page: date, Ang, Raag, writer, the shabad, and two ways to listen (recitation and Katha). Lines or Page layout comes from Settings. While audio plays, the current line is tinted in place.
Done when: it opens on the newest day the server has, with its recordings, and works with the fixtures before any day is fetched.

### Calendar

A month view with SGPC's Jantri dates marked. Any date up to today opens its Hukamnama. Days already on the phone are in bold. The web adds "Important days" and "On this day" (each earlier year's Rahao line).
Done when: every date since 2002 opens. Mobile still lacks On this day.

### Vaak

A random shabad from Sri Guru Granth Sahib Ji, in the same Ang view as Today, with "take another". No audio, no date.

### Saved

Hukamnamas and lines kept with an optional note (up to 140 characters). Stored in MMKV; nothing leaves the phone.

### Now Playing

Dark palette always. One big line at a time with the previous and next dimmed; a Shabad view with the lit line; a seek bar. For Katha: "Now explaining", and the chapter list behind a button.
Done when: lock-screen controls work with the screen off, and lines light only for matching timings.

### Settings

Layout (Lines or Page) first, then reading toggles, appearance, Alerts (mobile, in progress), sources, and in dev builds a Developer section (day server, audio server). The web adds Reset.

### Line sheet

Every translation for one line with its source named, where the line is read in the recitation, where the Katha explains it, and Play from here, Copy, Share line, Save.

### Share

A menu: text and link now; Status image "coming soon" until the PNGs are wired in. On phones the web opens the system share sheet directly.

## Success measures

There is no analytics in the code. These measures use data the system already has:

| Measure                                            | Where it comes from                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Today's day written each morning, and when         | `publishedAt` in `days/<date>.json`; poll logs                                        |
| Today's recitation and Katha both read-along ready | Merged timings in the day file; align.yml run results                                 |
| Past days with timings                             | `timings/` keys in R2; archive logs                                                   |
| Devices signed up, by alert mode                   | `devices` table in D1                                                                 |
| Alerts delivered                                   | Expo tickets and receipts in the push consumer's logs; `DeviceNotRegistered` removals |
| Store installs and ratings                         | App Store Connect and Play Console, once live                                         |

Targets are not set. See open questions.

## Open questions

- **Evening (Sandhia) Hukamnama.** HukamnamaSahib.com publishes one; BaniDB gives one a day. Is it wanted, and is there a source?
- **Asking SGPC.** We stream and keep nothing. Should we ask SGPC for permission anyway, or to keep audio for offline and a podcast?
- **Katha transcript.** Out of v1 (as the code stands), or offered as an opt-in "automatic transcript"?
- **Share-image handle.** `packages/share-card/src/layout.ts` prints `@dailyhukamnama`. Does the owner hold those social accounts, or should the images print `hukamnama.app`?
- **Measuring use.** Is any analytics wanted, given no sign-in and a privacy-first product? If not, which of the measures above are enough?
- **First run.** Build the three-step flow from the blueprint before launch, or launch with Settings only?
- **Offline.** Is "days already opened are kept" enough for v1, or is the 30-day text and Wi-Fi audio download needed?
- **Speed and sleep timer.** Still wanted in v1?
- **Gurdwara TV screen.** Second wave or skip? The blueprint said skip.
