"""Getting the audio: SGPC's MP3 (or a local file) as 16 kHz mono samples,
with the Last-Modified the timings will be checked against."""

import os
import shutil
import subprocess
import tempfile
import urllib.request
from email.utils import parsedate_to_datetime

import numpy as np
import soundfile as sf

from .runtime import SR

UA = "hukam-aligner/0.1"


def iso(http_date):
    """`Wed, 02 Dec 2026 00:23:48 GMT` -> `2026-12-02T00:23:48+00:00`, the form
    Day's `lastModified` parses."""
    return parsedate_to_datetime(http_date).isoformat()


def fetch(src, workdir):
    """(local mp3 path, lastModified or None). Last-Modified is read off the
    same GET that brings the bytes, never a separate HEAD: SGPC overwrites the
    file at the same URL every day, and a HEAD could describe a different file
    from the one downloaded a moment later."""
    if not src.startswith(("http://", "https://")):
        return src, None
    path = os.path.join(workdir, os.path.basename(src.split("?")[0]) or "audio.mp3")
    req = urllib.request.Request(src, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=120) as r, open(path + ".part", "wb") as f:
        lm = r.headers.get("Last-Modified")
        want = r.headers.get("Content-Length")
        shutil.copyfileobj(r, f)
    # A dropped connection can end the copy early with no error; a short file
    # would give timings that stop partway and look plausible.
    if want and os.path.getsize(path + ".part") != int(want):
        raise RuntimeError(f"downloaded {os.path.getsize(path + '.part')} of {want} bytes from {src}")
    os.replace(path + ".part", path)
    return path, iso(lm) if lm else None


def decode(path):
    """Mono float32 samples at the model's rate. ffmpeg is a system dependency
    (brew/apt), not a Python one."""
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, "a.wav")
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-i", path, "-ar", str(SR), "-ac", "1", "-f", "wav", wav],
            check=True,
        )
        a = sf.read(wav, dtype="float32")[0]
    return np.ascontiguousarray(a)
