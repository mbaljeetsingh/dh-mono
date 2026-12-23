# Privacy form answers — derived from code

Fill Apple's App Privacy section and Play's Data safety form from this file,
not from memory. If the code starts collecting something new (analytics, crash
reports, accounts), change this file, `apps/web/public/privacy/index.html` and
both store forms in the same release.

Privacy policy URL for both stores: `https://hukamnama.app/privacy/`

## What the app sends anywhere

| Data                                                         | Where                               | Code                                             |
| ------------------------------------------------------------ | ----------------------------------- | ------------------------------------------------ |
| Expo push token, platform (alerts on only)                   | D1 `devices` via `PUT /api/devices` | `src/hooks/use-alerts.ts`, `src/utils/alerts.ts` |
| Time zone, alert mode and time, Katha ready (alerts on only) | D1 `devices`                        | same; schema in `apps/web/db/schema.ts`          |
| IP address, as a SHA-256 hash, for an hour's rate limit      | D1 `rate_limits`                    | `apps/web/src/pipeline/devices.ts` (`hash`)      |

Turning alerts off sends `DELETE /api/devices`, which removes the row. Expo's
push service delivers the notifications (to APNs and FCM) as a processor.

Settings, saved lines, fetched days and where each Katha was left live on the
device only (MMKV). On-device data is not "collected" in either store's sense.

Other traffic, none of it carrying personal data: audio from sgpc.net, days from
hukamnama.app, a random shabad from api.banidb.com (Random, `src/utils/random-shabad.ts`).

**Not collected — do not declare:** accounts, email, name, analytics or usage
data (no analytics SDK), crash or diagnostics data (no Sentry), location
(a time zone is not a location in either store's terms), contacts, photos,
audio (the microphone is off in `app.json`), advertising identifiers,
purchases.

## Apple — App Privacy

- Data used to track you: **None**. No ATT prompt.
- Data linked to you: **None**.
- Data not linked to you:

| Apple category | Items     | Purpose           |
| -------------- | --------- | ----------------- |
| Identifiers    | Device ID | App Functionality |

## Play — Data safety

- Collects data: **Yes** · Shares data: **No** (Expo is a processor)
- Encrypted in transit: **Yes** (HTTPS only)
- Users can request deletion: **Yes**, by turning alerts off in Settings
- Account creation: **No**

| Play category       | Type                | Optional | Purpose           |
| ------------------- | ------------------- | -------- | ----------------- |
| Device or other IDs | Device or other IDs | Yes      | App functionality |

## Ratings

Scripture and devotional audio, no user-to-user content, no ads, no
purchases. Expect Everyone / 4+.

## Ads declaration

No ads.
