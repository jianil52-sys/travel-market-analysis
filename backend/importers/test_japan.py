import unittest
import japan


class SourceTests(unittest.TestCase):
    def test_month_coverage_and_totals(self):
        result = japan.extract(japan.read_local())
        annual = {y: (a, b) for y, a, b in result['annual']}
        self.assertEqual(annual[2025], (42683301, 14731615))
        self.assertEqual(len(annual), 62)
        national = {(y, code): vals for y, code, _, vals, _ in result['series']}
        self.assertEqual(sum(national[2025, 'OUT'][3:6]), 3092187)
        self.assertEqual(sum(national[2025, 'ALL']), 42683301)
        self.assertIsNone(national[2026, 'ALL'][11])
        self.assertNotIn((2026, 'OUT'), national)
        self.assertEqual(len(national[2006, 'OUT']), 12)
        self.assertEqual(national[2025, 'CN'][0], 980520)

    def test_bad_source_rejected(self):
        with self.assertRaises(ValueError):
            japan.verify(japan.SOURCES[0], b"invalid")
