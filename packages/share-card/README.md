# @dh/share-card

The share images, drawn from one `Day`: the WhatsApp Status image, the Instagram and
Facebook post with its explanations, and a card for one line.

| Format           | Size             | What's on it                                                                                                              |
| ---------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `status`         | 1080×1920 (9:16) | ਅੱਜ ਦਾ ਹੁਕਮਨਾਮਾ header, the whole shabad as one paragraph, Prof. Sahib Singh's viakhya, then the date, the Ang and the site |
| `post`           | 1080×1350 (4:5)  | The shabad alone, larger                                                                                                  |
| `pa`, `hi`, `en` | 1080×1350 (4:5)  | What the shabad means in that language, posted after `post`. Up to 3 images each on long days                             |
| `line`           | 1080×1080 (1:1)  | One verse (the Rahao line by default) with its translation, and `▶ m:ss` when the recitation timing is known              |

All use the "Darbar" frame: a thin amber rule, small rosette corners and the lotus divider. Images are always light.

- `src/layout.ts`: `cardHtml(day, format, options)` builds one self-contained HTML page per card.
- `src/frame.ts`: the frame kit (the "Darbar" frame chosen for share images) as builders that return a node tree. `toSvg` turns the tree into markup. The app can map the same tree onto `react-native-svg`.
- `src/fit.ts`: auto-fit, described below.
- `src/text.ts`: what goes on the card: the viakhya, the Punjabi date, the source names, and text clean-up.
- `fonts/`: Mukta Mahee (OFL, `fonts/OFL.txt`), 500 to 800, and Mukta for the Hindi (`fonts/OFL-Mukta.txt`), from google/fonts.

PNGs are rendered by [`tools/share-render`](../../tools/share-render/render.ts)
with Chromium. That is the decision below.

## The shaping test: Satori or a browser?

**Verdict: the browser (Playwright/Chromium).** No Satori build is both
correct and able to run in a Cloudflare Worker.

`scripts/shaping-test.ts` (`vp run @dh/share-card#shaping-test`) draws two
things the same way, at the same size, with the same TTFs:

- Ang 623 (1 Dec 2026) at 1080×1920: the whole shabad and Sahib Singh's viakhya.
- A strip of cases that day lacks: sihari before a conjunct, pairin ਹ and ਵ, yakash, udaat, ੴ, and the nukta letters.

Each is drawn three ways:

| Renderer                                              | Gurmukhi                                                                                                | Runs in a Worker (workerd 1.20261123)                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Chromium (HarfBuzz), the reference                    | correct                                                                                                 | —                                                                                                                                                                                                                                                                                                                                                                                    |
| Satori **0.64.3** (shapes with harfbuzzjs 0.10)       | **identical to Chromium**: 79 px differ on the page and 148 on the strip at 60% fuzz, all anti-aliasing | **No.** HarfBuzz's Emscripten loader reads `self.location.href`, which Workers lack, so it throws `TypeError … reading 'href'`. Given a `location` shim, it embeds `hb.wasm` as bytes and compiles it at runtime. Workers refuse that ("Wasm code generation disallowed by embedder"), and the request hangs until the runtime cancels it. Satori has no hook to pass the module in. |
| Satori **0.32.0** (the last opentype.js-only release) | **wrong** (below)                                                                                       | Yes, with `satori/standalone` and `yoga.wasm` imported as a module. Its output is byte-identical to Node's.                                                                                                                                                                                                                                                                          |

What opentype.js gets wrong in Satori 0.32. Ang 623 is in
`samples/shaping/shabad-opentype-vs-chromium.png` and the strip is in
`stress-opentype-vs-chromium.png`, Satori on the left in both.

- **Sihari.** It's drawn after its consonant instead of before it, on every sihari on the page: ਵਿਚਿ, ਜਪਿ, ਹਰਿ, ਕਿਲਵਿਖ, ਸਲਾਮਤਿ, ਗਤਿ, ਬਿਚਾਰੁ, ਜਿਸੁ, ਮਿਟਾਈ, and on the strip ਸਤਿ and ਹਿਰਦੈ. ਹਰਿ reads as ਹਰ followed by a stray hook.
- **Pairin ਰ.** It isn't formed. The virama shows and a full ਰ follows: ਪ੍ਰਭੂ, ਪ੍ਰਭ and ਬ੍ਰਹਮ on Ang 623, and ਕ੍ਰਿਪਾ, ਪ੍ਰਿਥਮੇ, ਦ੍ਰਿਸਟਿ and ਤ੍ਰਿਸਨਾ on the strip.
- **Pairin ਹ and ਵ.** Same failure: ਤਿਨ੍ਹ, ਉਨ੍ਹਾ, ਪੜ੍ਹਿਆ, ਸ੍ਵਾਮੀ.
- **Tippi with sihari.** It collides with the misplaced sihari (ਵਿੰਗਾ, ਚਿੰਦਿਅੜੇ, ਚਿੰਤਾ).
- **Bindi with bihari.** It's lost in ਨਹੀਂ and ਕਰਹੀਂ.
- **Nukta letters.** ਸ਼ ਖ਼ ਗ਼ ਜ਼ ਫ਼ ਲ਼ get the dot beside the letter instead of under it.
- **What it gets right.** Aunkar and dulainkar, adhak, ੴ, ॥੧॥ marks, and tippi or bindi on letters with no sihari.

Two things from the test that hold for either renderer:

- **Use the full TTFs.** With fontsource's per-script WOFF subsets, Satori drew the date, commas and hyphens as tofu, because it ignores `unicode-range`.
- **BaniDB's teeka has misordered text.** One word comes with tippi typed before aunkar (ਸਮੰੁਦਰ), which Chromium also draws as a broken cluster with a dotted circle. `normalizeText` reorders tippi or bindi after the vowel sign. NFC can't do this, because both marks have combining class 0. This rule belongs in `@dh/core` once a second surface needs it.

If Satori ships HarfBuzz as an importable `WebAssembly.Module`, run this test
again. Moving the cards into the Worker would then be a renderer swap: the
layout is plain HTML and CSS with flex boxes. Cloudflare Browser Rendering is
the other way to render inside Cloudflare.

## Auto-fit

Text has to be measured by the shaper that draws it, so the page sizes itself:

1. `fitSteps` lists sizes from largest to smallest. The translation shrinks in proportion to the Gurbani, down to a floor.
2. If the card has a translation, the same sizes repeat without it. On a long day the viakhya gives way before the Gurbani gets small.
3. The page runs `chooseFit` over those steps and keeps the first one where the text block fits its box. The page inlines `chooseFit`'s own source, so the browser runs the same code the tests check.
4. The page sets `<html data-fit>` to the chosen step, or to `overflow`. `share-render` refuses to save an overflowing card. Gurbani is never cut off.

Tested on the extremes of a year of BaniDB Hukamnamas (Dec 2025 to Dec 2026),
kept in `days/`:

| Day                     | Ang | Verses | Status                        | Post | Line |
| ----------------------- | --- | ------ | ----------------------------- | ---- | ---- |
| 2025-12-26, shortest    | 590 | 6      | shabad 64px with viakhya 38px | 76px | 84px |
| 2026-12-01, the fixture | 623 | 18     | 49px with viakhya 29px        | 58px | 84px |
| 2025-12-18, 8 shabads   | 952 | 62     | shabad alone, 37px            | 30px | 84px |
| 2026-04-26, longest     | 766 | 54     | shabad alone, 32px            | 26px | 84px |

Sample PNGs for every day and format are in `samples/<date>/`.
