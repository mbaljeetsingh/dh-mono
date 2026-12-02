"""The Katha (about an hour, one Giani) to `chapters`.

The Giani reads the whole shabad first, then explains it, quoting a verse or
half of one each time he turns to it. A chapter marks each turn:

1. kp-mono's window matcher (one forward pass, 15 s windows every 5 s) points
   at windows that might hold a verse. It is generous on purpose: explanation
   shares the verse's vocabulary, so on its own it cannot tell a quote from
   talk about one (both score 0.55-0.7 on 2 Dec 2026).
2. For each such window and verse, ctc.spot finds the longest run of the
   verse's consecutive words actually said there. A quote is a run of at
   least MIN_WORDS words (or two thirds of a short line, such as the
   heading) that fits (FIT_MIN). One or two shared words ("ਅੰਮ੍ਰਿਤ",
   "ਨਿਹਚਲ ਘਰਿ") are talk, not a quote.
3. Quotes that follow each other within READING_GAP are one passage. A
   passage covering most of the verses is the shabad read through: one
   chapter, "Shabad read in full". Any other passage is the Giani reciting
   his way to the verse he explains next (on 2 Dec 2026, verse 5 then 6 when
   turning back to 6), so its chapter is the verse it ends on, starting where
   that verse's quote starts.
4. Consecutive chapters of the same verse are merged into the first: the
   Giani returning to the line he is explaining.
"""

import math

from . import ctc, lines as L, matcher, runtime, timing
from .recitation import loudness, onset
from .runtime import FRAME, SR

CAND = 0.45  # window score worth checking with CTC; deliberately low
MIN_WORDS = 3
FIT_MIN = 0.6
# Quotes closer than this belong to one reading.
READING_GAP = 12.0
# Share of the verses a stretch must cover to be the full reading.
READING_COVER = 0.75
FULL = "Shabad read in full"


def quotes(lp, dur, verses):
    """Every verse quote, [{verse, first, last, words, fit}] in time order,
    times in seconds."""
    lines = L.match_lines(verses)
    windows = runtime.transcribe_sliced(lp, dur, timing.WIN, timing.HOP)
    rows = matcher.score_matrix(windows, lines, timing.BLEND)
    found = []
    for w, row in zip(windows, rows):
        for v in range(len(verses)):
            if row[v] < CAND:
                continue
            f0 = int(max(0.0, w["start"] - 2) / FRAME)
            f1 = int(min(dur, w["end"] + 2) / FRAME)
            q = ctc.spot(lp, f0, f1, lines[v]["text"])
            if q and q["words"] >= min(MIN_WORDS, math.ceil(q["of"] * 2 / 3)) and q["fit"] >= FIT_MIN:
                found.append({**q, "verse": v, "first": q["first"] * FRAME, "last": q["last"] * FRAME})
    # Overlapping windows find the same quote again; where two verses claim
    # the same words, the longer, better-fitting run is the quote.
    found.sort(key=lambda q: -q["words"] * q["fit"])
    kept = []
    for q in found:
        if all(q["last"] < k["first"] or q["first"] > k["last"] for k in kept):
            kept.append(q)
    return sorted(kept, key=lambda q: q["first"])


def passages(qs):
    """Quotes grouped into runs no more than READING_GAP apart."""
    out = []
    for q in qs:
        if out and q["first"] - out[-1][-1]["last"] <= READING_GAP:
            out[-1].append(q)
        else:
            out.append([q])
    return out


def align(audio, verses, log=print):
    dur = len(audio) / SR
    lp = runtime.emissions_all(audio)
    qs = quotes(lp, dur, verses)
    db, thr = loudness(audio)
    at = lambda q: round(onset(db, thr, q["first"]), 2)  # noqa: E731

    chapters = []
    for p in passages(qs):
        verses_in = {q["verse"] for q in p}
        if len(verses_in) >= READING_COVER * len(verses):
            log(f"  {p[0]['first']:7.1f}-{p[-1]['last']:7.1f}  read in full ({len(p)} quotes)")
            chapters.append({"start": at(p[0]), "label": FULL})
            continue
        # The passage's verse is the one it ends on, from where the last
        # unbroken run of quotes of it begins.
        k = len(p) - 1
        while k > 0 and p[k - 1]["verse"] == p[-1]["verse"]:
            k -= 1
        new = not chapters or chapters[-1].get("verse") != p[k]["verse"]
        for q in p:
            log(
                f"  {q['first']:7.1f}  verse {q['verse']:2d}  {q['words']:2d}/{q['of']:2d} words  "
                f"fit {q['fit']:.2f}{'  -> chapter' if new and q is p[k] else ''}"
            )
        if new:
            chapters.append({"start": at(p[k]), "verse": p[k]["verse"]})
    return {"durationSec": round(dur, 2), "chapters": chapters}
