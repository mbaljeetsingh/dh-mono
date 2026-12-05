# App Review notes

## Review notes (App Store Connect "App Review Information"; Play "App access" takes the same text)

The app has no accounts, so there is no demo account: "Sign-in required" is
off (`demoRequired: false` in `store.config.json`). Play's "App access" form:
answer that all functionality is available without special access.

> Hukamnama shows the daily Hukamnama (the day's reading from the Guru Granth
> Sahib) published at Sri Darbar Sahib, Amritsar, with its recitation and Katha
> (explanation) audio.
>
> No sign-in is needed: the app has no accounts at all. Everything is available
> on first launch.
>
> - **Read-along**: on Today, play the Hukamnama recording. Each line lights as
>   it is recited.
> - **Background audio**: playback continues with the screen locked
>   (UIBackgroundModes audio), which is the point of a listening app.
> - **Notifications** are optional (Settings > Alerts). They need no account:
>   the app registers only its push token, time zone and the chosen alert
>   time, and turning alerts off deletes them.
> - **Photos (add only)**: sharing a day hands its image to the system share
>   sheet, whose Save Image needs it. The app never reads the photo library.
> - **Content**: the audio is the Shiromani Gurdwara Parbandhak Committee's own
>   public archive, streamed from sgpc.net; the app hosts none. Gurbani text and
>   translations come from BaniDB. The app is independent and not affiliated
>   with SGPC. There are no purchases and no ads.

## Play Console declarations (one-time)

- Ads: **No**
- App access: all functionality is available without special access
- Target audience: 13 and over. The app suits everyone, but choosing under-13
  brings Play's Families policy, which questions the push token; nothing here
  is designed for children.
- News app: **No**
- Government app: **No**. Financial features: **None**. Health: **No**
- Content rating (IARC): reference/religious text and audio; no violence,
  no user-generated content, no user interaction, no sharing of location, no
  purchases. Expect Everyone / PEGI 3.
- Data safety: from [privacy-answers.md](./privacy-answers.md)
- Account deletion: not applicable, the app has no accounts
- Foreground service (media playback): Android asks why the app runs one:
  playing audio the person started, with a media notification to control it.
  Play wants a short video of it (start the Hukamnama, lock the phone, show the
  notification's controls); a screen recording from a phone is enough.

## App Store Connect (one-time, not in EAS Metadata)

- App Privacy: from [privacy-answers.md](./privacy-answers.md)
- Age rating questionnaire: none of the items apply → 4+. Apple's 2026
  questions (social media, location sharing, dating, messaging) are all No.
- Price: Free, all territories
- Content rights: the app shows third-party content (SGPC's audio, BaniDB's
  text) and does not claim rights to it; see "SGPC permission" in
  [README.md](./README.md)
- Export compliance: `ITSAppUsesNonExemptEncryption` is false in `app.json`,
  so Apple asks nothing
