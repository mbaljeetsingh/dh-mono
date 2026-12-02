"""The Hukamnama's recitation (about 7 minutes, one reader) to `lines`.

Three steps, each doing what it is good at:

1. kp-mono's window matcher (timing.py) decides which verse is being read and
   in what order, repeats included. The greeting and the Fateh compete as
   lines of their own (lines.EXTRA) and are dropped afterwards.
2. A CTC forced alignment (ctc.py) places each of those verses on the model's
   40 ms frames, and scores how well it fits. A verse the matcher put on
   speech that is not that verse fits at ~0.0; real ones fit at 0.5-1.0
   (2 Dec 2026), so anything under FIT_MIN is dropped rather than shown.
3. Edges from the audio's loudness: a line starts at the onset of its first
   word and runs until the next line starts, unless the reader stops for
   longer than JOIN, in which case it ends when the voice does. That keeps a
   line lit through the short breath between lines without lighting the
   Fateh or the pause before the second reading.
"""

import numpy as np

from . import ctc, lines as L, runtime, timing
from .runtime import FRAME, SR

FIT_MIN = 0.3
# A pause longer than this is the reader stopping, not a breath between
# lines (between lines on 2 Dec 2026: 0.5-3 s; before the Fateh, 7 s).
JOIN = 3.5
# How far a start may be pulled back to the voice onset: the model emits a
# word's first token at or just after its onset (within 0.1 s on 2 Dec).
ONSET_BACK = 1.0
LOUD_HOP = 0.05
QUIET_RUN = 0.3  # seconds of quiet that count as the voice having stopped


def loudness(audio):
    step = int(SR * LOUD_HOP)
    n = len(audio) // step
    db = 20 * np.log10(np.sqrt((audio[: n * step].reshape(n, step) ** 2).mean(axis=1)) + 1e-5)
    # Halfway between the quiet floor and the voice: the recordings differ
    # in level day to day, the gap between pause and voice (~30 dB) does not.
    return db, (np.percentile(db, 10) + np.percentile(db, 90)) / 2


def onset(db, thr, t):
    """The voice onset at or just before `t`."""
    i = int(t / LOUD_HOP)
    lo = max(0, int((t - ONSET_BACK) / LOUD_HOP))
    while i - 1 >= lo and db[i - 1] >= thr:
        i -= 1
    return i * LOUD_HOP


def offset(db, thr, t, limit):
    """Where the voice stops after `t` (the last word's token): the start of
    the first QUIET_RUN of quiet, or `limit`."""
    run = int(QUIET_RUN / LOUD_HOP)
    i, end = int(t / LOUD_HOP), min(len(db), int(limit / LOUD_HOP))
    while i < end:
        if db[i] < thr and (db[i : i + run] < thr).all():
            return i * LOUD_HOP
        i += 1
    return limit


def sequence(long_w, short_w, lines, n_verses, dur):
    """kp-mono's two-scale argmax and crossing refinement: [{start, end,
    line_idx}] verses only, in order, same-verse neighbours merged."""
    lw, sw = timing.shifted(long_w, dur), timing.shifted(short_w, dur)
    case = {"video_id": "", "uem": {"start": 0, "end": dur}, "lines": lines}
    segs = timing.align_two_scale(case, lw, sw, list(range(len(lines))))["segments"]
    segs = timing.refine_boundaries(segs, sw, lines)
    out = []
    for s in segs:
        # kp-mono drops anything under 2 s as too short to be a line.
        if s["end"] - s["start"] < 2:
            continue
        if s["line_idx"] >= n_verses:  # greeting, Fateh: kept until here so
            out.append(None)  # they separate the verses either side
            continue
        prev = out[-1] if out else None
        if prev and prev["line_idx"] == s["line_idx"]:
            prev["end"] = s["end"]
        else:
            out.append(dict(s))
    return [s for s in out if s]


def align(audio, verses, log=print):
    dur = len(audio) / SR
    lp = runtime.emissions_all(audio)
    long_w = runtime.transcribe_sliced(lp, dur, timing.WIN, timing.HOP)
    short_w = runtime.transcribe_windows(audio, timing.SHORT_WIN, timing.SHORT_HOP, "short windows")
    lines = L.match_lines(verses)
    texts = {l["line_idx"]: l["text"] for l in lines}
    segs = sequence(long_w, short_w, lines, len(verses), dur)

    placed = ctc.align(lp, segs, texts)
    keep = [(s, p) for s, p in zip(segs, placed) if p["first"] is not None and p["fit"] >= FIT_MIN]
    for s, p in zip(segs, placed):
        if (s, p) not in keep:
            log(f"  dropped verse {s['line_idx']} at {s['start']:.0f}-{s['end']:.0f}s (fit {p['fit']:.2f})")
    if len(keep) < len(segs):
        # Again without them, so a dropped verse's band cannot hold its
        # neighbours' tokens.
        segs = [s for s, _ in keep]
        placed = ctc.align(lp, segs, texts)

    db, thr = loudness(audio)
    starts = [onset(db, thr, p["first"] * FRAME) for p in placed]
    out = []
    for k, (s, p) in enumerate(zip(segs, placed)):
        nxt = starts[k + 1] if k + 1 < len(starts) else dur
        stop = offset(db, thr, p["last"] * FRAME, nxt)
        end = nxt if nxt - stop <= JOIN else stop
        out.append({"verse": s["line_idx"], "start": round(starts[k], 2), "end": round(end, 2)})
        log(
            f"  {starts[k]:7.2f}-{end:7.2f}  verse {s['line_idx']:2d}  fit {p['fit']:.2f}  "
            f"{verses[s['line_idx']]['gurmukhi'][:48]}"
        )
    check(out, len(verses))
    return {"durationSec": round(dur, 2), "lines": out}


def check(lines, n_verses):
    """What read-along's binary search (verseAt) needs, asserted rather than
    hoped for."""
    for a, b in zip(lines, lines[1:]):
        assert a["end"] <= b["start"], f"overlap: {a} {b}"
    for l in lines:
        assert 0 <= l["verse"] < n_verses and l["end"] > l["start"], l
