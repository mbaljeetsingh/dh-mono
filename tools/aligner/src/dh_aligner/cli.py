"""uv run align --day <day.json> --kind recitation|katha [--audio <file-or-url>] --out <file>

Writes one `Audio` object in @dh/core's Day schema (`day.audio.recitation`
or `day.audio.katha`): url, lastModified, durationSec, and lines or chapters.

When nothing in the recording matches the day's text, it writes a mismatch
report instead ({"mismatch": true, url, lastModified, text}) and exits 3, so
align.yml can tell it from a failure (exit 1 and the rest). Without a
Last-Modified (a local --audio file with no --last-modified) a report can't
be tied to the file, so that is exit 1 with no report.
"""

import argparse
import json
import os
import sys
import tempfile
import time

from . import audio, katha, recitation

# Nothing matched: the recording and the day's text are of different Hukamnamas.
# Running it again gives the same answer, so align.yml reports it rather than failing.
MISMATCH = 3

# SGPC's dated file for each day, never overwritten; same rule as @dh/core's
# sgpcAudioUrl (hukamnamaaudio/SGPCNETddmmyy.mp3, kathaaudio/kathaddmmyy.mp3).
SGPC_PATH = {"recitation": "hukamnamaaudio/SGPCNET", "katha": "kathaaudio/katha"}


def sgpc_url(date, kind):
    y, m, d = date.split("-")
    return f"https://hs.sgpc.net/{SGPC_PATH[kind]}{d}{m}{y[2:]}.mp3"


def log(msg):
    print(msg, file=sys.stderr, flush=True)


def main(argv=None):
    p = argparse.ArgumentParser(prog="align", description=__doc__.splitlines()[0])
    p.add_argument("--day", required=True, help="a Day JSON file (its verses are what is matched)")
    p.add_argument("--kind", required=True, choices=["recitation", "katha"])
    p.add_argument("--audio", help="MP3 file or URL (default: SGPC's dated file for the Day and --kind)")
    p.add_argument("--url", help="the URL to record for a local --audio file (default: SGPC's dated file)")
    p.add_argument(
        "--last-modified",
        help="Last-Modified to record for a local --audio file, as ISO 8601; for a URL it is read from the download",
    )
    p.add_argument("--out", required=True, help="where to write the Audio JSON")
    a = p.parse_args(argv)

    with open(a.day) as f:
        day = json.load(f)
    verses = day["verses"]
    # The day's verse ids: which text this was matched against. Timings name verses by their
    # place in it, so the web app merges them only into a day with this same text.
    text = ",".join(str(v["id"]) for v in verses)
    dated = sgpc_url(day["date"], a.kind)
    src = a.audio or dated
    with tempfile.TemporaryDirectory() as work:
        log(f"fetching {src}")
        path, last_modified = audio.fetch(src, work)
        samples = audio.decode(path)
    t = time.monotonic()
    log(f"aligning {a.kind}: {len(samples) / 16000:.0f}s of audio, {len(verses)} verses")
    if a.kind == "recitation":
        result = recitation.align(samples, verses, log)
        found = result["lines"]
    else:
        result = katha.align(samples, verses, log)
        found = result["chapters"]
    log(f"done in {time.monotonic() - t:.0f}s: {len(found)} {'lines' if a.kind == 'recitation' else 'chapters'}")
    url = src if src.startswith("http") else (a.url or dated)
    lm = last_modified or a.last_modified
    if not found and not lm:
        # A mismatch is tied to the file by its Last-Modified; without one it can't be
        # reported, so it fails like any other error.
        log("nothing matched, and the download had no Last-Modified")
        return 1
    if not found:
        # Written out as timings, an empty result would look like a day with nothing to
        # follow. A report instead, naming the file and the text that didn't match, so the
        # web app stops asking until one of them changes (pipeline/mismatch.ts).
        # "::warning::" puts the reason at the top of the run's page on GitHub.
        log(
            ("::warning::" if os.environ.get("GITHUB_ACTIONS") else "")
            + f"The {a.kind} recording for {day['date']} doesn't match the day's text. "
            + "BaniDB or SGPC may have another day's Hukamnama under this date."
        )
        report = {
            "mismatch": True,
            "url": url,
            "lastModified": lm,
            "text": text,
        }
        with open(a.out, "w") as f:
            json.dump(report, f, indent=2)
            f.write("\n")
        return MISMATCH

    out = {"url": url, "text": text}
    if lm:
        out["lastModified"] = lm
    else:
        log("no Last-Modified: players will not trust these timings (timingsMatch)")
    out.update(result)
    with open(a.out, "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
        f.write("\n")
    log(f"wrote {a.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
