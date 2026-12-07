# Hukamnama — listing copy

Limits: App Store name 30, subtitle 30, keywords 100; Play title 30, short
description 80, full description 4000. Every claim here must stay true of the
app; check it against the code before a release.

## Identity

| Field                  | Value                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------- |
| Name (both stores)     | `Hukamnama App` (13); plain "Hukamnama" is taken. On the phone: `Hukamnama`           |
| Apple subtitle         | `Daily from Sri Darbar Sahib` (27)                                                    |
| Play short description | `Today's Hukamnama from Sri Darbar Sahib, with its audio and Katha, read along.` (79) |
| Apple primary category | Lifestyle                                                                             |
| Apple secondary        | Books                                                                                 |
| Play category          | Lifestyle                                                                             |
| Support URL            | `https://hukamnama.app`                                                               |
| Privacy policy URL     | `https://hukamnama.app/privacy/`                                                      |
| Support email          | `hukamnama@beejaysoft.com` (as Kirtan Player's `kirtanplayer@beejaysoft.com`)         |
| Price                  | Free, no in-app purchases, no ads                                                     |

## Full description (both stores)

> The daily Hukamnama from Sri Darbar Sahib, Amritsar, read the way it sits on
> the Ang and heard with its own recitation and Katha.
>
> READ ALONG
> Play the morning's recitation and each line lights as it is read. The Katha
> follows line by line too, so you always know which line is being explained.
>
> AN ALERT THE MOMENT IT'S OUT
> Be told as soon as the Hukamnama is published at Sri Darbar Sahib, or every
> day at a time you choose. Another alert when the Katha is ready, if you like.
>
> READ IT YOUR WAY
> Line by line with English and Punjabi translations (Prof. Sahib Singh), or as
> one page the way it sits on the Ang. Larivaar, visraam colours and text size
> are yours to set, in light or dark.
>
> ANY DAY SINCE 2002
> Open any date from the calendar, with Sangrand, Gurpurabs and Masya from
> SGPC's Jantri, and see the same date's Hukamnama in earlier years.
>
> SHARE IT
> Send the Hukamnama, a single line or a link to the moment in the audio.
>
> NO ACCOUNT, NOTHING TRACKED
> No sign-in, no ads, no analytics. What you save stays on your phone.
>
> Hukamnama is an independent app and is not affiliated with the Shiromani
> Gurdwara Parbandhak Committee. Recordings stream from SGPC's public archive
> at sgpc.net; Gurbani and translations come from BaniDB.

## Apple keywords

`hukamnama,gurbani,darbar sahib,golden temple,sikh,katha,sgpc,amritsar,mukhwak,gurmukhi,vaak`

## Screenshots

Captured from Release builds (no dev menu, no Developer settings) on a real day
with its timings, status bar set to 9:41 and full:

1. Today, Lines view, a line lit (the recitation paused there)
2. Today, Page view
3. A line's sheet: its translations, the moment in the audio, share
4. Calendar on a full month, with the Jantri's important days
5. Settings: layout and reading choices

All in light mode (Now Playing is always dark, so it isn't in the set).

Apple: iPhone at 1206×2622 (iPhone 17 Pro, native; one of the 6.9"/6.3" sizes
App Store Connect accepts) and iPad 13" at 2064×2752, needed while
`supportsTablet` is on. No alpha channel in either: Apple rejects it. Play: at
least two phone screenshots, 9:16 at 1080×1920 (the emulator is set to that
size with `adb shell wm size 1080x1920`, so nothing is padded or cropped).
Play's 7" and 10" tablet slots are optional (the app installs on tablets
without them; with them it can show in Play's tablet lists): the same five at
9:16, 1440×2560, from the Pixel Tablet emulator (`wm size 1440x2560`). Its
launcher draws a taskbar over every app in Android 14 that won't hide, so it was
off while capturing (`adb shell pm disable-user --user 0
com.google.android.apps.nexuslauncher`, `pm enable` after). The tablet's 1 and
2 are the day's page (5 Dec, opened by link), not the Today tab: Today had moved
on to a day whose Katha wasn't out yet.

The set is in `store/screenshots/` (`ios-iphone`, `ios-ipad`,
`android-phone`, `android-tablet`), numbered in the order above. Play's icon and feature graphic
are in the same folder (`play-icon.png`, `play-feature-graphic.png`).
