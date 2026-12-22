"""The Hukamnama's recitation (about 7 minutes, one reader) to `lines`.

Four steps, each doing what it is good at:

1. kp-mono's window matcher (timing.py) decides which verse is being read and
   in what order, repeats included. The greeting and the Fateh compete as
   lines of their own (lines.EXTRA) and are dropped afterwards.
2. That order is corrected: a line that stands in the Hukamnama several times goes
   to the right copy (right_copy), and verses the matcher passed over are tried
   where they would stand (fill).
3. A CTC forced alignment (ctc.py) places each of those verses on the model's
   40 ms frames, and scores how well it fits. A verse the matcher put on
   speech that is not that verse fits at ~0.0; real ones fit at 0.5-1.0
   (2 Dec 2026), so anything under FIT_MIN is dropped rather than shown, unless
   the words heard there are the verse's own (was_read).
4. Edges from the audio's loudness: a line starts at the onset of its first
   word and runs until the next line starts, unless the reader stops for
   longer than JOIN, in which case it ends when the voice does. That keeps a
   line lit through the short breath between lines without lighting the
   Fateh or the pause before the second reading.
"""

import numpy as np

from . import ctc, fold, lines as L, runtime, timing
from .runtime import FRAME, SR

FIT_MIN = 0.3
# Fit falls fast when the model spells a verse its own way ("ਸਹੁ ਨੇੜਾ ਧਨ ਕਮਲੀਏ" for
# "ਸਹੁ ਨੇੜੈ ਧਨ ਕੰਮਲੀਏ": 0.27), so a verse under FIT_MIN also stays if the words heard
# where it was placed are its own. Over 6 days of verses tried in every hole, those
# read had fit 0.11 or more and likeness 0.84 or more, and the rest fit 0.03 or less.
HEARD_FIT, HEARD = 0.1, 0.8
# The most verses in a row taken as passed over rather than not read.
SKIP_MAX = 3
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


def was_read(lp, p, text):
    """Whether the audio bears out a verse where ctc.align placed it."""
    if p["first"] is None or p["fit"] < HEARD_FIT:
        return False
    if p["fit"] >= FIT_MIN:
        return True
    return fold.score(runtime._decode(lp[p["first"] : p["last"] + 1]), text, True) >= HEARD


def borne_out(lp, segs, texts, log):
    """The segments whose verse was read, and where ctc.align places them."""
    placed = ctc.align(lp, segs, texts)
    keep = []
    for s, p in zip(segs, placed):
        if was_read(lp, p, texts[s["line_idx"]]):
            keep.append(s)
        else:
            log(f"  dropped verse {s['line_idx']} at {s['start']:.0f}-{s['end']:.0f}s (fit {p['fit']:.2f})")
    if len(keep) < len(segs):
        # Again without them, so a dropped verse's band cannot hold its
        # neighbours' tokens.
        placed = ctc.align(lp, keep, texts)
    return keep, placed


def right_copy(segs, texts):
    """The same line can stand in a Hukamnama several times ("ਸਲੋਕੁ ॥" four times on
    24 Nov 2026), and the matcher, scoring text alone, calls every reading of it the
    first. So each takes the copy that leads into the verse read next, or else follows
    the one before; with neither, the copy nearest the verse before.

    A Vaar's opening "ਸਲੋਕੁ ਮਃ ੩ ॥" also loses to the "ਮਃ ੩ ॥" further down, which it
    contains. So a line read out of its place goes to one containing it, or contained in
    it, that leads into the verse read next."""
    # Folded, as the matcher compares them: copies differ by their "॥੧॥". Spaces at the
    # ends, so that `in` finds whole words.
    folded = {i: f" {fold.fold(t)} " for i, t in texts.items()}
    out = [dict(s) for s in segs]
    for k, s in enumerate(out):
        before = out[k - 1]["line_idx"] if k else None
        after = out[k + 1]["line_idx"] if k + 1 < len(out) else None
        text = folded[s["line_idx"]]
        same = [i for i, t in folded.items() if t == text]
        lead = folded.get(after - 1) if after is not None else None
        if lead and (before is None or s["line_idx"] != before + 1) and (text in lead or lead in text):
            same.append(after - 1)
        if len(same) < 2:
            continue
        s["line_idx"] = min(
            same,
            key=lambda i: (
                (after is None or i + 1 != after) + (before is None or i - 1 != before),
                after is None or i + 1 != after,
                abs(i - (before if before is not None else 0)),
            ),
        )
    return out


def skipped(segs, n_verses):
    """Segments for the verses the matcher may have passed over, each held to the hole it
    would fill: those between two verses read in order, and where the reader goes back,
    the verse after the one he left and the one before the one he went to. Only guesses:
    `fill` keeps those the audio bears out."""
    out = []
    ends = [None, *segs, None]
    for a, b in zip(ends, ends[1:]):
        i = a["line_idx"] if a else -1
        j = b["line_idx"] if b else n_verses
        if i < j <= i + SKIP_MAX + 1:
            guess = list(range(i + 1, j))
        else:
            guess = [v for v in dict.fromkeys((i + 1, j - 1)) if 0 <= v < n_verses]
        lo = a["end"] if a else 0.0
        hi = b["start"] if b else None
        out.append([{"start": lo, "end": hi, "line_idx": v, "guess": True} for v in guess])
    return out


def fill(lp, segs, texts, n_verses, dur, log):
    """`segs` with the verses that were read but the matcher passed over: a one-word
    heading ("ਛੰਤੁ ॥") too short to win a window, or a verse whose words its neighbours
    share. On 84 of 242 days (Jan 2025 to Dec 2026) some verse was never lit."""
    groups = skipped(segs, n_verses)
    trial = []
    for k, g in enumerate(groups):
        trial += [{**s, "end": dur if s["end"] is None else s["end"]} for s in g]
        if k < len(segs):
            trial.append(segs[k])
    placed = ctc.align(lp, trial, texts)
    out = []
    for s, p in zip(trial, placed):
        if s.get("guess"):
            if not was_read(lp, p, texts[s["line_idx"]]):
                continue
            log(f"  filled verse {s['line_idx']} at {p['first'] * FRAME:.0f}s (fit {p['fit']:.2f})")
            s = {"start": p["first"] * FRAME, "end": p["last"] * FRAME, "line_idx": s["line_idx"]}
        out.append(s)
    return out


def edges(placed, db, thr, dur):
    """(start, end) in seconds of each line ctc.align placed."""
    spoken = [(p["last"] + 1) * FRAME for p in placed]  # when each last token is over
    # No start goes back over the line before: straight after a one-word heading, with no
    # pause between, the voice's onset is the heading's own.
    starts = [max(onset(db, thr, p["first"] * FRAME), lo) for p, lo in zip(placed, [0, *spoken])]
    out = []
    for k, p in enumerate(placed):
        nxt = starts[k + 1] if k + 1 < len(starts) else dur
        stop = offset(db, thr, p["last"] * FRAME, nxt)
        # Nor does a line end before its last token does: a heading said quietly can be
        # under the threshold throughout, and would end before it began.
        out.append((starts[k], max(nxt if nxt - stop <= JOIN else stop, spoken[k])))
    return out


def align(audio, verses, log=print):
    dur = len(audio) / SR
    lp = runtime.emissions_all(audio)
    long_w = runtime.transcribe_sliced(lp, dur, timing.WIN, timing.HOP)
    short_w = runtime.transcribe_windows(audio, timing.SHORT_WIN, timing.SHORT_HOP, "short windows")
    lines = L.match_lines(verses, L.recited)
    texts = {l["line_idx"]: l["text"] for l in lines}
    segs, _ = borne_out(lp, sequence(long_w, short_w, lines, len(verses), dur), texts, log)
    # Only then the corrections: verses the matcher only imagined would crowd the holes.
    segs = right_copy(segs, texts)
    if segs:
        segs = fill(lp, segs, texts, len(verses), dur, log)
    segs, placed = borne_out(lp, segs, texts, log)

    db, thr = loudness(audio)
    times = edges(placed, db, thr, dur)
    out = []
    for s, p, (start, end) in zip(segs, placed, times):
        out.append({"verse": s["line_idx"], "start": round(start, 2), "end": round(end, 2)})
        log(
            f"  {start:7.2f}-{end:7.2f}  verse {s['line_idx']:2d}  fit {p['fit']:.2f}  "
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
