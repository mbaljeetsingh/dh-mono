# aligner

Turns a day's SGPC audio into read-along data in `@dh/core`'s `Day` format:
`lines` for the Hukamnama recitation (which verse is being read, second by
second) and `chapters` for the Katha (where the Giani turns to each verse).
Python, because the ASR model is; it runs in GitHub Actions or by hand, never
in an app.

It is a port of kp-mono's `packages/aligner` (the same author's kirtan
aligner, at 6f51797): the same model, folding, window matcher and two-scale
argmax, copied with a note at the top of each file. What is new is what a
single known reader needs and kirtan did not: a CTC forced alignment that puts
each line on the model's 40 ms frames (`ctc.py`), a quote spotter for the
Katha, and the reader's own spoken forms (`lines.py`).

## Setup

```bash
cd tools/aligner
uv venv && uv pip install -e .
```

`ffmpeg` must be on `PATH` (`brew install ffmpeg`); it decodes the MP3s and is
not a Python dependency. The first run downloads the ASR model (184 MB, int8
ONNX, CPU only) from Hugging Face,
[karansea/indicconformer-stt-pa-ctc-shabad-preview](https://huggingface.co/karansea/indicconformer-stt-pa-ctc-shabad-preview),
pinned to one revision in `runtime.py`.

## Commands

```bash
vpx scripts/day.ts --out day.json                      # today's Day from BaniDB (--date YYYY-MM-DD for another;
                                                       # with ORIGIN=https://hukamnama.app, the site's day, as align.yml does)
uv run align --day day.json --kind recitation --out recitation.json
uv run align --day day.json --kind katha --out katha.json
vpx scripts/validate.ts --day day.json --recitation recitation.json --katha katha.json [--out merged.json]
vpx scripts/validate.ts                                # checks the fixtures in fixtures/
uv run python -m unittest dh_aligner.test_recitation   # the rules around the model; no download
```

`align` downloads SGPC's file for `--kind` (or `--audio <file-or-url>`) and
writes one `Audio` object, the value for `day.audio.recitation` or
`day.audio.katha`: `url`, `lastModified` (from the download's own response,
not a separate HEAD, since SGPC can upload a day's file again), `durationSec`, and
`lines` or `chapters`. For a local file pass `--last-modified`; without one
the output has none, and `timingsMatch()` will never light it. Progress and a
line-by-line table go to stderr. If nothing matched (the recording is of another
Hukamnama than the day's text), it writes a mismatch report to `--out` instead
(`{"mismatch": true, url, lastModified, text}`, `text` being the day's verse ids)
and exits 3; align.yml sends that to the web app and ends green with a warning.
With no Last-Modified (a local `--audio` file and no `--last-modified`) a
mismatch can't be tied to the file: exit 1 and no report.

`validate.ts` merges the output into the Day, parses it with `parseDay`, and
checks what the schema cannot: verse indices exist, lines are sorted and do
not overlap (`verseAt` is a binary search), and the audio is SGPC's dated
file for the Day's date.

`.github/workflows/align.yml` runs all of this for one date and kind
(`workflow_dispatch`; the web app's poll starts it for today's recordings, the
archive for past days), waits up to 48 minutes for one of today's that isn't
there yet, skips a kind SGPC has no dated file for, and PUTs the
output to the web app's `/api/timings/<date>/<kind>`. The poll (today) or the
archive (past days) merges it into the day; the aligner never writes day files
(AGENTS.md, "The pipeline"). Any date can be aligned: SGPC keeps a dated file
per day (`hukamnamaaudio/SGPCNETddmmyy.mp3`, `kathaaudio/kathaddmmyy.mp3`).

## How it works

**Recitation** (`recitation.py`), about 7 minutes, ~20 s on an M-series Mac:

1. kp-mono's window matcher (15 s windows from one forward pass, 8 s windows
   run on their own, per-second argmax) decides which verse is read when,
   repeats included. The greeting (ਸਤਿ ਨਾਮੁ ਸ੍ਰੀ ਵਾਹਿਗੁਰੂ ਸਾਹਿਬ ਜੀ) and the
   Fateh compete as lines of their own and are dropped afterwards, and the
   heading is matched as it is read ("ਮਹਲਾ ੫" as "ਮਹਲਾ ਪੰਜਵਾਂ"). These
   are what the 1 Dec probe needed cut by hand; here the same mechanism
   handles them every day.
2. Two corrections to what the matcher says was read (`right_copy`, `fill`). A line
   that stands in the Hukamnama several times ("ਸਲੋਕੁ ॥" before each Salok, a
   Chhant's refrain) goes to the copy that leads into the verse read next, not
   always the first. And in each hole where a verse was passed over, or where the
   reader went back, the verses that could stand there are tried in the CTC
   alignment, and kept where the audio bears them out.
3. A CTC forced alignment places those verses on the 40 ms frames, each held
   within 8 s of where the matcher put it, with a gap state between lines for
   pauses and anything else said. Each line gets a fit score (how close its
   letters sit to the model's own best guess). On 2 Dec real lines fit
   0.54-1.0 and a verse forced onto the wrong speech 0.00-0.02, so below 0.3 a
   line is dropped, unless the words heard there are its own (`was_read`): the
   model's spelling alone can take a verse read clearly down to 0.11.
4. A line starts at the voice onset of its first word and lasts until the next
   line starts, unless the reader stops for more than 3.5 s (before the
   Fateh, at the end), when it ends where the voice does.

**Katha** (`katha.py`), about an hour, ~1 minute:

1. The window matcher over one forward pass points at windows that might hold
   a verse, generously: explanation shares the verse's words, so its scores
   cannot separate a quote from talk about one.
2. `ctc.spot` finds the longest run of the verse's consecutive words actually
   said in each such window. A quote is at least 3 words (or two thirds of a
   short line, like the heading) fitting at 0.6 or better.
3. Quotes within 12 s of each other form a passage. A passage covering three
   quarters of the verses is the shabad read through: one chapter, "Shabad
   read in full". Any other passage becomes a chapter for the verse it ends
   on (the Giani recites his way to the verse he explains next), and
   consecutive chapters of the same verse merge into the first.

## Accuracy, 2 Dec 2026 (Dhanasari Mahala 5, ang 671, 11 verses)

Checked against the model's own greedy transcript and the audio's loudness,
not by ear. Fixtures: `fixtures/{day,recitation,katha}-2026-12-02.json`.

**Recitation**: 18 lines, all 11 verses found, in the order read: heading,
1-2, 1-2 again, 3-10, 9-10 again, the Fateh (unlit), then the second reading's
heading, 1 and 2. Every line start is within 0.1 s of a speech onset in the
loudness, and of the model's first token of that line. The window matcher
alone put them 2-4 s early, which is why `ctc.py` exists. Nothing was dropped
for a poor fit.

**Katha**: 12 chapters. "Shabad read in full" at 0:10, the heading read again
where the explanation begins (6:40), then verses 1-10 each once, in order,
where the Giani turns to them (7:25 ... 43:16). The last 17 minutes are a
general discourse with no quote of this shabad, and get no chapter. Recaps
(verse 5 recited on the way back to 6; verse 5 again before 10) were folded
into the verse that followed, as intended.

**Known limits**

- `JOIN`, `MIN_WORDS` and the gap costs were tuned on one day of audio and are
  not measured across days. What counts as read (`was_read`) and the corrections
  before it were, in Dec 2026: on 19 days not used to tune them, verses never lit
  went from 42 to 2.
- A one-word heading the model mishears ("ਪਉੜੀ" as "ਭਾੜੀ") stays unlit, as does a
  short verse it garbles ("ਸਦ ਕੁਰਬਾਣੈ ਜਾਉ").
- A verse can also be unlit because it wasn't read: on 24 Oct 2026 the text holds
  two shabads and the reader stopped after the first.
- A Katha quote is found only if its window scores at least 0.45 on the
  window matcher; a quote buried in a window of talk can be missed.
- A misheard first letter shortens a quote's run (on 2 Dec "ਤਨੁ" heard as
  "ਧਨੁ"), which can move a chapter's start a word or two late, or drop a
  2-word quote altogether.
- The full-reading rule needs three quarters of the verses read within 12 s
  of each other. A Giani who reads the shabad slowly with commentary between
  lines would get per-verse chapters instead.
- Words and their spelling come from BaniDB; the model sometimes spells a
  word another way (ਪੰਜਵਾਂ / ਪੰਜਵਾ). CTC tolerates it at a lower fit.
