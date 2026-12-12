import unittest

from scripts.genesis.compare_face_trials import compare


class TrialTests(unittest.TestCase):
    def test_misses_count_and_same_set_required(self):
        row = dict(model_id="synthetic", model_version="1", threshold=".7",
                   consented="yes", elapsed_ms="8", pair_id="A", same="1", score="")
        other = dict(row, pair_id="B", same="0", score=".8")
        results = compare([row, other, dict(row, model_version="2", score=".9"),
                           dict(other, model_version="2", score=".1")])
        self.assertEqual(results[0]["coverage"], .5)
        self.assertEqual(results[0]["false_accept_rate"], 1)
        self.assertEqual(results[0]["false_reject_rate"], 1)
        self.assertEqual(results[1]["false_reject_rate"], 0)
        for bad in [dict(row, consented="no"), dict(row, score="nan"),
                    dict(row, model_version="2"), dict(row, pair_id="C", threshold=".8")]:
            with self.assertRaises(ValueError):
                compare([row, other, bad])
