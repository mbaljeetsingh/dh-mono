"""The rules around the model, on made-up verses: no download, no audio.

    uv run python -m unittest dh_aligner.test_recitation
"""

import unittest

import numpy as np

from dh_aligner import lines as L
from dh_aligner import recitation as R

# Two chhants, each opened by the same headings, as on 24 Nov 2026.
TEXTS = dict(
    enumerate(["ਸਲੋਕੁ ॥", "ਊਚਾ ਅਗਮ ਅਪਾਰ ॥੧॥", "ਛੰਤੁ ॥", "ਜਿਉ ਜਾਨਹੁ ॥", "ਸਲੋਕੁ ॥", "ਨਿਰਤਿ ਨ ਪਵੈ ॥", "ਛੰਤੁ ॥", "ਊਚਾ ਅਗਮ ਅਪਾਰ ॥੨॥"])
)


def segs(*verses):
    return [{"start": 10.0 * k, "end": 10.0 * k + 9, "line_idx": v} for k, v in enumerate(verses)]


def order(verses):
    return [s["line_idx"] for s in R.right_copy(segs(*verses), TEXTS)]


def guesses(*verses):
    return [[g["line_idx"] for g in hole] for hole in R.skipped(segs(*verses), len(TEXTS))]


class RightCopy(unittest.TestCase):
    def test_a_repeated_heading_belongs_to_the_verse_it_leads_into(self):
        self.assertEqual(order([0, 1, 3, 0, 5]), [0, 1, 3, 4, 5])

    def test_copies_that_differ_by_their_number_are_copies(self):
        self.assertEqual(order([5, 6, 1]), [5, 6, 7])

    def test_the_first_copy_stays_when_it_is_the_one_read(self):
        self.assertEqual(order([0, 1, 0, 1, 2]), [0, 1, 0, 1, 2])

    def test_the_second_reading_starts_at_the_top_again(self):
        self.assertEqual(order([5, 6, 7, 0, 1]), [5, 6, 7, 0, 1])

    def test_a_vaars_opening_heading_is_not_the_shorter_one_below(self):
        vaar = dict(enumerate(["ਸਲੋਕੁ ਮਃ ੩ ॥", "ਪਰਥਾਇ ਸਾਖੀ ॥", "ਮਃ ੩ ॥", "ਗੁਰਮੁਖਿ ਹੋਇ ॥"]))
        read = R.right_copy(segs(2, 1, 2, 3, 2, 1), vaar)
        self.assertEqual([s["line_idx"] for s in read], [0, 1, 2, 3, 0, 1])

    def test_a_verse_in_its_place_stays_though_the_next_was_passed_over(self):
        chhant = dict(enumerate(["ਏਕ ॥", "ਸਤਿ ਸਾਂਈ ਸੰਤ ॥", "ਸੰਤ ॥", "ਮਿਲੇ ॥"]))
        read = R.right_copy(segs(0, 1, 3), chhant)
        self.assertEqual([s["line_idx"] for s in read], [0, 1, 3])


class Skipped(unittest.TestCase):
    def test_nothing_is_guessed_between_neighbours(self):
        self.assertEqual(guesses(0, 1, 2)[1:3], [[], []])

    def test_verses_passed_over_and_those_at_either_end(self):
        self.assertEqual(guesses(1, 3), [[0], [2], [4, 7]])

    def test_going_back_tries_both_sides_of_the_jump(self):
        self.assertEqual(guesses(2, 2)[1], [3, 1])


class Edges(unittest.TestCase):
    def lines(self, db, *spans):
        placed = [{"first": a, "last": b} for a, b in spans]
        times = R.edges(placed, np.array(db), -40, len(db) * R.LOUD_HOP)
        R.check([{"verse": 0, "start": round(a, 2), "end": round(b, 2)} for a, b in times], 1)
        return times

    def test_a_quiet_one_word_heading_before_a_pause_still_ends_after_it_starts(self):
        for at in range(250, 260):
            for tokens in (0, 1):
                self.lines([-80.0] * 2000, (200, 249), (at, at + tokens), (600, 700))

    def test_a_verse_said_straight_after_a_heading_starts_after_it(self):
        heading, verse = self.lines([-10.0] * 2000, (250, 255), (258, 700))
        self.assertGreater(verse[0], heading[0])


class Spoken(unittest.TestCase):
    def test_headings_as_the_model_writes_them(self):
        self.assertEqual(L.spoken("ਸੋਰਠਿ ਮਹਲਾ ੯ ॥"), "ਸੋਰਠਿ ਮਹਲਾ ਨਾਵਾਂ ॥")
        self.assertEqual(L.recited("ਜੈਤਸਰੀ ਮਹਲਾ ੫ ਛੰਤ"), "ਜੈਤਸਰੀ ਮਹਲਾ ਪੰਜਵਾਂ ਸੰਤ")

    def test_the_katha_does_not_take_saint_for_a_heading(self):
        self.assertEqual(L.match_lines([{"gurmukhi": "ਛੰਤੁ ॥"}])[0]["text"], "ਛੰਤੁ ॥")


if __name__ == "__main__":
    unittest.main()
