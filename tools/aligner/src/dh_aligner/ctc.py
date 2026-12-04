"""Where each line starts and ends, to the model's 40 ms frame: a CTC forced
alignment of the line sequence the window matcher found.

New in Daily Hukamnama, not in kp-mono. The window matcher (timing.py) is good at WHICH
line is being read and in what order, and kp-mono's boundaries are tuned for
kirtan, where a line is sung for 20-60 seconds. SGPC's reader takes 8-20
seconds a line, and on 2 Dec 2026 the window boundaries landed 2-4 s after
the next line had begun (checked against the model's own greedy transcript),
which lights a quarter of every line wrong. The CTC frames already exist from
the long pass, so placing the known text on them costs a second.

The alignment is the standard CTC path (blank, t1, blank, t2, ..., tn, blank
per line) with a gap state between lines that absorbs anything that is not
the next line: a pause, the greeting, the Fateh. Each line is held to a band
around where the matcher put it, so a line can never wander to a repeat of
itself elsewhere in the recording.
"""

import numpy as np

from . import fold
from .runtime import BLANK, FRAME, _load

# Per speech frame, what explaining it as gap costs over explaining it as the
# line. In align() it only has to keep a known line from spreading thin; in
# spot() it is also how much mismatch a quote may carry and stay one run (at
# 0.5 a single misheard letter split "ਜਿਸ ਕਾ ਤਨੁ ਮਨੁ..." in two; at 2.0 runs
# began reaching into the explanation around them, 2 Dec 2026).
GAP_COST = 0.5
SPOT_COST = 1.0
# How far (seconds) a line may move from where the window matcher put it.
BAND = 8.0
NEG = -1e9


def gap_emission(lp, cost=GAP_COST):
    """What a frame scores as gap: the model's best guess, less GAP_COST on
    frames where that guess is a letter. Only speech is charged: a line's
    blank states are free on a quiet frame, and charging the gap there too
    let a line stretch over long silences between a few forced letters."""
    best = lp.max(axis=1)
    return best - cost * (lp.argmax(axis=1) != BLANK)


def tokens(text):
    """The model's sentencepiece ids for a line's text, punctuation and
    digits removed as fold does (no phonetic folding: the model spells
    canonically)."""
    _, sp = _load()
    return sp.encode(fold.fold(text, False))


def align(lp, segs, texts):
    """segs: [{start, end, line_idx}] in order, seconds; texts: line_idx ->
    text. Returns per segment {first, last, fit}: the frames its first and last
    tokens are emitted on, and how well its tokens fit the audio (1.0 when
    every token is the model's own top choice where it was placed)."""
    if not segs:  # nothing matched, or every match was dropped (12 Mar 2019)
        return []
    T = len(lp)
    gap_emit = gap_emission(lp)
    # State layout: G, [line 0 chain], G, [line 1 chain], ..., G.
    col, is_gap, skip, owner = [], [], [], []
    for k, s in enumerate(segs):
        col.append(-1), is_gap.append(True), skip.append(True), owner.append(-1)
        toks = tokens(texts[s["line_idx"]])
        prev = None
        for j, t in enumerate(toks):
            col.append(BLANK), is_gap.append(False), skip.append(False), owner.append(k)
            # A token may skip the blank before it unless it repeats the token
            # before that (CTC's rule); the first token may come straight from
            # the gap.
            col.append(t), is_gap.append(False), skip.append(j == 0 or t != prev)
            owner.append(k)
            prev = t
        col.append(BLANK), is_gap.append(False), skip.append(False), owner.append(k)
    col.append(-1), is_gap.append(True), skip.append(True), owner.append(-1)
    col, is_gap, skip, owner = map(np.array, (col, is_gap, skip, owner))
    S = len(col)

    # Emissions per state, with each line's states masked outside its band.
    emit = np.where(is_gap[None, :], gap_emit[:, None], lp[:, np.maximum(col, 0)])
    t_idx = np.arange(T)[:, None]
    for k, s in enumerate(segs):
        lo = int(max(0, (s["start"] - BAND) / FRAME))
        hi = int(min(T, (s["end"] + BAND) / FRAME))
        m = owner == k
        out = (t_idx < lo) | (t_idx >= hi)
        emit[:, m] = np.where(out, NEG, emit[:, m])

    score = np.full(S, NEG)
    score[0] = emit[0, 0]
    score[1] = emit[0, 1]
    back = np.zeros((T, S), dtype=np.int8)
    for t in range(1, T):
        stay = score
        step = np.concatenate(([NEG], score[:-1]))
        jump = np.where(skip, np.concatenate(([NEG, NEG], score[:-2])), NEG)
        best = np.maximum(stay, np.maximum(step, jump))
        back[t] = np.where(best == stay, 0, np.where(best == step, 1, 2))
        score = best + emit[t]

    s = int(S - 1 if score[S - 1] >= score[S - 2] else S - 2)
    path = np.empty(T, dtype=np.int64)
    for t in range(T - 1, -1, -1):
        path[t] = s
        s -= int(back[t, s])

    out = [{"first": None, "last": None, "regret": []} for _ in segs]
    for t, st in enumerate(path):
        k = owner[st]
        if k < 0 or col[st] == BLANK:
            continue
        o = out[k]
        if o["first"] is None:
            o["first"] = t
        o["last"] = t
        # How far the line's token sits below the model's own best guess at
        # this frame: ~0 when the line is what was said, several nats when
        # the alignment had to force it onto other speech.
        o["regret"].append(float(lp[t].max() - lp[t, col[st]]))
    for o in out:
        r = o.pop("regret")
        o["fit"] = float(np.exp(-np.mean(r))) if r else 0.0
    return out


def words_of(text):
    """(token ids, word index per token) for a line."""
    _, sp = _load()
    ids = tokens(text)
    word, w = [], -1
    for i in ids:
        if sp.id_to_piece(i).startswith("▁") or w < 0:
            w += 1
        word.append(w)
    return ids, word


def spot(lp, f0, f1, text):
    """The best run of whole consecutive words of `text` said in frames
    [f0, f1), for the Katha, where the Giani quotes a line or half of one in
    the middle of explaining it. A gap state either side absorbs the
    explanation; entering and leaving are allowed only at word edges.

    Returns {first, last, words, fit} (frames absolute), or None when no word
    of the line was placed. `words` is how many of the line's words the run
    covers, `fit` as in align()."""
    ids, word = words_of(text)
    n = len(ids)
    if not n:
        return None
    x = lp[f0:f1]
    T = len(x)
    # Chain states: blank, t0, blank, t1, ..., t(n-1), blank -> 2n+1.
    col = np.full(2 * n + 1, BLANK)
    col[1::2] = ids
    S = len(col)
    skip = np.zeros(S, dtype=bool)
    for j in range(1, n):
        skip[2 * j + 1] = ids[j] != ids[j - 1]
    starts = [j for j in range(n) if j == 0 or word[j] != word[j - 1]]
    ends = [j for j in range(n) if j == n - 1 or word[j] != word[j + 1]]
    entry = np.zeros(S, dtype=bool)
    exit_ = np.zeros(S, dtype=bool)
    for j in starts:
        entry[2 * j] = entry[2 * j + 1] = True
    for j in ends:
        exit_[2 * j + 1] = exit_[2 * j + 2] = True

    gap = gap_emission(x, SPOT_COST)
    emit = x[:, col]
    pre, chain, post = gap[0], np.where(entry, emit[0], NEG), NEG
    back = np.zeros((T, S), dtype=np.int8)  # 0 stay, 1 step, 2 skip, 3 from pre
    post_from = np.full(T, -1)  # chain state left from into `post`, or -1 stay
    for t in range(1, T):
        stay = chain
        step = np.concatenate(([NEG], chain[:-1]))
        jump = np.where(skip, np.concatenate(([NEG, NEG], chain[:-2])), NEG)
        enter = np.where(entry, pre, NEG)
        best = np.maximum(np.maximum(stay, step), np.maximum(jump, enter))
        back[t] = np.select([best == stay, best == step, best == jump], [0, 1, 2], 3)
        leave = np.where(exit_, chain, NEG)
        k = int(leave.argmax())
        if leave[k] > post:
            post, post_from[t] = leave[k], k
        post = post + gap[t]
        pre = pre + gap[t]
        chain = best + emit[t]

    # End in post, or still inside the chain at an exit state.
    k = int(np.where(exit_, chain, NEG).argmax())
    if chain[k] >= post:
        t, s = T - 1, k
    else:
        t = T - 1
        while post_from[t] < 0 and t > 0:
            t -= 1
        if post_from[t] < 0:
            return None
        s, t = int(post_from[t]), t - 1
    toks = []
    while t >= 0 and s >= 0:
        if col[s] != BLANK:
            toks.append((t, s))
        b = back[t, s]
        if b == 3 or t == 0:
            break
        s -= int(b)
        t -= 1
    if not toks:
        return None
    toks.reverse()
    regret = [float(x[t].max() - x[t, col[s]]) for t, s in toks]
    js = sorted({(s - 1) // 2 for _, s in toks})
    return {
        "first": f0 + toks[0][0],
        "last": f0 + toks[-1][0],
        "words": word[js[-1]] - word[js[0]] + 1,
        "of": word[-1] + 1,
        "fit": float(np.exp(-np.mean(regret))),
    }
