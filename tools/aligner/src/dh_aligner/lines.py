"""What each verse sounds like when read, and what else is said around it.

Matching text is not display text. Two things the reader says every day are
not in the verse text as printed, and both used to be matched to the wrong
verse (the 1 Dec probe needed them cut out by hand):

- The heading's number is read as an ordinal: "ਧਨਾਸਰੀ ਮਹਲਾ ੫" is read
  "ਧਨਾਸਰੀ ਮਹਲਾ ਪੰਜਵਾਂ". Folding strips digits, so without this the heading
  is two words and the spoken ordinal is left to match something else.
- The opening greeting and the closing Fateh are said every day and belong to
  no verse. They go in as extra lines that compete with the verses and are
  dropped from the output, so they soak up their own audio instead of each
  day's noise being cut by hand.
"""

import re

# Spoken ordinals for "ਮਹਲਾ N" / "ਮਃ N" (the Gurus' numbers in headings).
ORDINAL = {
    "੧": "ਪਹਿਲਾ",
    "੨": "ਦੂਜਾ",
    "੩": "ਤੀਜਾ",
    "੪": "ਚਉਥਾ",
    "੫": "ਪੰਜਵਾਂ",
    "੯": "ਨਾਵਾਂ",  # not ਨੌਵਾਂ: with that, the heading was dropped on every Mahala 9 day
}
_MAHALA = re.compile(r"(ਮਹਲਾ|ਮਃ)\s*([੧-੯])")

# Said by SGPC's reader every day, in no verse. Spelled as the model writes
# them, which is how they will be matched.
EXTRA = [
    "ਸਤਿ ਨਾਮੁ ਸ੍ਰੀ ਵਾਹਿਗੁਰੂ ਸਾਹਿਬ ਜੀ",
    "ਵਾਹਿਗੁਰੂ ਜੀ ਕਾ ਖਾਲਸਾ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ",
]

_CHHANT = re.compile(r"ਛੰਤੁ?(?=\s|$)")


def spoken(text):
    return _MAHALA.sub(lambda m: f"ਮਹਲਾ {ORDINAL.get(m.group(2), m.group(2))}", text)


def recited(text):
    """`spoken`, with the heading "ਛੰਤ" as the model writes it: "ਸੰਤ", every time. Not
    for the Katha, where that is the word "saint" and any mention of one would pass for
    the heading."""
    return _CHHANT.sub("ਸੰਤ", spoken(text))


def match_lines(verses, spoken=spoken):
    """[{line_idx, text}] for matching: every verse as read, then EXTRA.
    Indices >= len(verses) are not verses and never reach the output."""
    lines = [{"line_idx": i, "text": spoken(v["gurmukhi"])} for i, v in enumerate(verses)]
    lines += [{"line_idx": len(verses) + k, "text": t} for k, t in enumerate(EXTRA)]
    return lines
