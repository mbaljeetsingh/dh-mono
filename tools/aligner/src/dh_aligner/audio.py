"""Getting the audio: SGPC's MP3 (or a local file) as 16 kHz mono samples,
with the Last-Modified the timings will be checked against."""

import os
import subprocess
import tempfile
import time
import urllib.request
from email.utils import parsedate_to_datetime
from http.client import HTTPException

import numpy as np
import soundfile as sf

from .runtime import SR

UA = "dh-aligner/0.1"
# SGPC's server sometimes stops partway: on 11 Dec 2026 one Katha download held its run
# for 29 minutes, until the job's own timeout. So STALL_SEC without a byte is a failure,
# and so is FETCH_MAX_SEC in all, for a server that trickles. Of 50 runs measured, most
# downloads took under 10 s and the slowest that finished took 222 s.
STALL_SEC, FETCH_MAX_SEC = 60, 5 * 60
FETCH_TRIES = 2


def iso(http_date):
    """`Wed, 02 Dec 2026 00:23:48 GMT` -> `2026-12-02T00:23:48+00:00`, the form
    Day's `lastModified` parses."""
    return parsedate_to_datetime(http_date).isoformat()


def fetch(src, workdir):
    """(local mp3 path, lastModified or None). Last-Modified is read off the
    same GET that brings the bytes, never a separate HEAD: SGPC sometimes
    uploads a day's file again, and a HEAD could describe a different file from
    the one downloaded a moment later."""
    if not src.startswith(("http://", "https://")):
        return src, None
    path = os.path.join(workdir, os.path.basename(src.split("?")[0]) or "audio.mp3")
    for left in range(FETCH_TRIES - 1, -1, -1):
        try:
            lm = download(src, path)
            return path, iso(lm) if lm else None
        except (OSError, HTTPException) as e:  # refused, reset, timed out or cut short
            if not left:
                raise
            print(f"  download failed ({e}); trying again", flush=True)


def download(src, path):
    """`src` whole at `path`, or an error, never a hang. Returns its Last-Modified."""
    deadline = time.monotonic() + FETCH_MAX_SEC
    req = urllib.request.Request(src, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=STALL_SEC) as r, open(path + ".part", "wb") as f:
        # read1, not read: read waits for a full block, so a trickle would never
        # get back to the deadline.
        while block := r.read1(1 << 16):
            f.write(block)
            if time.monotonic() > deadline:
                raise TimeoutError(f"{src} was still arriving after {FETCH_MAX_SEC} s")
        lm = r.headers.get("Last-Modified")
        want = r.headers.get("Content-Length")
    # A dropped connection can end the copy early with no error; a short file
    # would give timings that stop partway and look plausible.
    got = os.path.getsize(path + ".part")
    if want and got != int(want):
        raise OSError(f"downloaded {got} of {want} bytes from {src}")
    os.replace(path + ".part", path)
    return lm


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
