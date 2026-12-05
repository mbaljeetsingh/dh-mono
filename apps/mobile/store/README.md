# Store submission pack

Everything needed to fill in App Store Connect and Play Console without
rediscovering it on submission day. Modelled on kp-mono's, minus the demo
account: Hukamnama has no sign-in.

| File                                         | What it answers                                                      |
| -------------------------------------------- | -------------------------------------------------------------------- |
| [listing.md](./listing.md)                   | Name, subtitle, descriptions, keywords, categories, screenshots      |
| [privacy-answers.md](./privacy-answers.md)   | Apple App Privacy + Play Data safety, derived from code              |
| [review-notes.md](./review-notes.md)         | App Review / Play "App access" notes and the one-time declarations   |
| `../store.config.json`, `../store.config.js` | The App Store listing as EAS Metadata (pushed, not typed; see below) |

## Public URLs

| What           | URL                                                                    | Source                               |
| -------------- | ---------------------------------------------------------------------- | ------------------------------------ |
| Privacy policy | https://hukamnama.app/privacy/                                         | `apps/web/public/privacy/index.html` |
| Support / site | https://hukamnama.app                                                  |                                      |
| Support email  | hukamnama@beejaysoft.com                                               |                                      |
| App Store      | https://apps.apple.com/app/id6842475072                                | `ascAppId` in `eas.json`             |
| Google Play    | https://play.google.com/store/apps/details?id=com.beejaysoft.hukamnama |                                      |

Both stores hold the privacy URL and Play fetches it at review, so it must not
move. There is no account-deletion URL: there are no accounts.

Once a listing is live, put its URL in `apps/web/src/lib/stores.ts`
(`STORE_URLS`): the site's badges are greyed out until then.

## Open risks (decide before submitting)

1. **SGPC permission.** The app streams SGPC's archive from sgpc.net. Apple's
   guideline 5.2.2 lets a reviewer ask for proof that the content's owner
   permits it, and App Store Connect's "Content Rights" question asks whether
   you have the rights to third-party content. Kirtan Player streams the same
   archive; whatever answer and evidence worked there, use here. The listing
   and review notes already say the app is independent and not affiliated
   with SGPC.
2. **Microphone string.** The app never records, so `app.json` turns
   expo-audio's microphone permission off (and `RECORD_AUDIO` on Android).
   The recorder is still compiled in, so App Store Connect may email an
   ITMS-90683 "missing purpose string" notice after the first upload. If it
   does, set expo-audio's `microphonePermission` to a specific sentence
   rather than restoring the generic default.
3. **Android foreground service.** Background playback runs a media-playback
   foreground service; Play asks for a declaration and a short video (see
   review-notes.md).

## Shared links

`hukamnama.app/` and `/YYYY-MM-DD` links open the app when it is installed.
The site serves both verification files (checked 2026-12-05):
`/.well-known/apple-app-site-association` (team `QWB397TGN2`) and
`/.well-known/assetlinks.json`, whose SHA-256 must be the **Play app signing**
certificate's (Play Console → Test and release → App integrity). Check it
against Play's once the app exists there: a build signed by anything else
opens links in the browser.

## Build and submit

From `apps/mobile`. EAS holds the signing credentials and the build numbers
(`appVersionSource: remote`, `autoIncrement`); `version` in app.json is the
user-facing one and moves only on a user-visible release.

```bash
pnpm dlx eas-cli build --platform all --profile production
pnpm dlx eas-cli submit --platform ios --profile production --latest
pnpm dlx eas-cli submit --platform android --profile production --latest
```

- **iOS** goes to TestFlight. `eas.json` holds the App Store Connect app
  (`ascAppId` 6842475072).
- **Android**: Play's API cannot create an app's first release, so upload the
  first `.aab` by hand in Play Console (Internal testing). After that,
  `submit` rolls builds out to the internal track (`eas.json`). Production
  stays a manual promotion there.
- The Android build needs `GOOGLE_SERVICES_JSON` in EAS (`app.config.ts`
  stops the build without it).

## The App Store listing, from the repo

`apps/mobile/store.config.json` is the App Store listing: description,
keywords, URLs, categories and review notes (EAS Metadata). Edit it there and
in `listing.md` together, then push it from `apps/mobile`:

```bash
DH_REVIEW_PHONE="+91 …" pnpm dlx eas-cli metadata:push
```

`store.config.js` is what EAS reads (`metadataPath` in `eas.json`): it adds the
App Store version (`app.json`'s, or `DH_STORE_VERSION` when App Store Connect is
already on the next one) and the review contact's phone (Apple requires one; the
repo is public, so it comes from the environment and only a push needs it).
**Never run `metadata:pull`**: it writes into `store.config.json`, phone
included, and that file is committed. Screenshots,
App Privacy and the age rating are not covered by EAS Metadata: set them in
App Store Connect. kp-mono found eas-cli can't send Apple's 2026 age-rating
questions, so the rating is left out of the JSON. For a later version, add
`releaseNotes` (Apple shows none on the first version). Play has no
equivalent; its listing is entered in Play Console from `listing.md`.

## Track strategy

1. TestFlight and Play internal testing first, on real phones: background
   audio and the lock screen, the media notification on Android, the morning
   alert and "Katha is ready", a shared link opening the app, a download
   playing offline.
2. Then production. Expect a day or two for Apple and several days for the
   first Play production review.

## Store assets

- The 1024 icon is `assets/images/icon.png` (no alpha, as Apple requires).
- Play also wants a 512×512 icon and a 1024×500 feature graphic:
  `store/screenshots/play-icon.png` (the 1024 icon scaled down) and
  `store/screenshots/play-feature-graphic.png`, rendered from
  `feature-graphic.html` next to it (the command is in its first comment).
- Screenshots: see listing.md.
