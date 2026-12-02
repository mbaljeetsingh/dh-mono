"""The ASR model and the two ways of reading a recording with it.

Ported from kp-mono packages/aligner/runtime.py at 6f51797 (2026-11-02). Kept:
the pinned model, chunked emissions, greedy CTC decode, the window grid and
both transcription passes, unchanged. Dropped: Supabase, the transcript
bucket and BaniDB, which Daily Hukamnama does not need (the Day file carries the verses).
Added: `emissions_all`, the stitched frames on their own, which both passes
here are cut from.
"""

import numpy as np

# Pinned because the upstream repo is a "preview": an unannounced push would
# move every score the floors below were measured on.
MODEL = "karansea/indicconformer-stt-pa-ctc-shabad-preview"
REVISION = "5fd2e89e3a43d31f47b0fb55fdce5ed50a91283f"

SR = 16000
# The export fails past ~60s of input (its attention cannot broadcast longer),
# so long audio goes through in chunks, each with context either side whose
# frames are thrown away. 45 + 2x5 stays clear of the limit.
CHUNK, CONTEXT = 45.0, 5.0
BLANK = 256  # CTC blank: 256 Gurmukhi pieces, then blank
FRAME = 0.04  # seconds per output frame

_model = None


def _load():
    """The ONNX session and tokenizer, loaded once per process."""
    global _model
    if _model is None:
        import onnxruntime as ort
        import sentencepiece as spm
        from huggingface_hub import hf_hub_download

        print(f"  loading ASR ({MODEL}@{REVISION[:8]})", flush=True)
        onnx = hf_hub_download(MODEL, "model.int8.onnx", revision=REVISION)
        tok = hf_hub_download(MODEL, "tokenizer.model", revision=REVISION)
        sp = spm.SentencePieceProcessor()
        sp.Load(tok)
        _model = (ort.InferenceSession(onnx, providers=["CPUExecutionProvider"]), sp)
    return _model


def _emissions(clip):
    sess, _ = _load()
    lp, n = sess.run(
        ["log_probs", "out_len"],
        {"audio": clip[None, :], "audio_len": np.array([len(clip)], dtype=np.int64)},
    )
    return lp[0, : int(n[0])]


def _decode(lp):
    """Greedy CTC: argmax per frame, collapse repeats, drop blanks."""
    _, sp = _load()
    ids, prev = [], -1
    for i in lp.argmax(-1).tolist():
        if i != prev and i != BLANK:
            ids.append(int(i))
        prev = i
    return sp.decode(ids).strip()


def _windows(dur, win, hop):
    """Window grid. The last window is clamped to the real audio length:
    recording it as a full `win` wide would push every derived timing past the
    end of the audio."""
    starts, t = [], 0.0
    while t + 1 < dur:
        starts.append(t)
        t += hop
    return [(s, min(s + win, dur)) for s in starts]


def emissions_all(audio):
    """[frames, vocab] log-probs for the whole recording, one forward pass in
    chunks with context either side."""
    dur = len(audio) / SR
    parts, t = [], 0.0
    while t < dur:
        a0, a1 = max(0.0, t - CONTEXT), min(dur, t + CHUNK + CONTEXT)
        lp = _emissions(audio[int(a0 * SR) : int(a1 * SR)])
        stride = (a1 - a0) / len(lp)
        parts.append(
            lp[int(round((t - a0) / stride)) : int(round((min(dur, t + CHUNK) - a0) / stride))]
        )
        t += CHUNK
    lp = np.concatenate(parts)
    # Windows index the stitched frames at a fixed FRAME, so every chunk must
    # have contributed exactly its share. A model whose out_len rounds
    # differently would drift a frame per chunk: seconds over a long
    # recording, with text landing on the wrong windows and no error at all.
    if abs(len(lp) - dur / FRAME) > 2:
        raise RuntimeError(
            f"stitched {len(lp)} frames for {dur:.1f}s of audio, expected "
            f"~{dur / FRAME:.0f} at {FRAME}s: the model's frame rate is not "
            f"what runtime.FRAME assumes"
        )
    return lp


def transcribe_sliced(lp, dur, win, hop):
    """Every window a greedy decode of its slice of the stitched frames. Nearly
    free once the frames exist (kp-mono measured RTF 0.075 for the forward pass
    on a CI runner). What it trades: each slice's frames heard audio beyond the
    window's edges, which places transitions early (measured -1.5s on kirtan)."""
    return [
        {"start": s, "end": e, "text": _decode(lp[int(s / FRAME) : int(e / FRAME)])}
        for s, e in _windows(dur, win, hop)
    ]


def transcribe_windows(audio, win, hop, label="windows"):
    """Every window run through the model on its own, hearing only itself, so
    its text is evidence about exactly that span. kp-mono measured RTF 0.16 on
    a runner for an 8s/2s grid: fine for the 7-minute recitation, too slow to
    be worth it for the hour of Katha."""
    dur = len(audio) / SR
    grid = _windows(dur, win, hop)
    out = []
    for i, (s, e) in enumerate(grid):
        out.append({"start": s, "end": e, "text": _decode(_emissions(audio[int(s * SR) : int(e * SR)]))})
        if i % 20 == 0:
            print(f"    {i}/{len(grid)} {label}", end="\r", flush=True)
    print(f"    {len(grid)}/{len(grid)} {label}", flush=True)
    return out
