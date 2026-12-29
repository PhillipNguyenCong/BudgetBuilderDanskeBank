import unittest

from worker import validate_choices


class ReviewTests(unittest.TestCase):
    def test_partial_or_misaligned_answers_are_not_applied(self):
        for choices in ([], ["FUN", "FUN"], ["TRANSFER"], ["SAVINGS"], ["groceries"]):
            with self.assertRaises(ValueError):
                validate_choices(choices, 1)

    def test_abstention_preserves_position(self):
        self.assertEqual(validate_choices(["REVIEW", "GROCERIES"], 2), ["REVIEW", "GROCERIES"])


if __name__ == "__main__":
    unittest.main()
