import os
import unittest
from unittest.mock import patch

import main


class DatasetTests(unittest.TestCase):
    def tearDown(self):
        main.load_dataset.cache_clear()

    def test_unconfigured_vercel_uses_labelled_demo(self):
        with patch.dict(os.environ, {"VERCEL": "1"}, clear=True):
            main.load_dataset.cache_clear()
            self.assertEqual(main.health(), {"status": "ok", "mode": "demo"})
            dashboard = main.make_dashboard("JP", 2025, 2, "all", "all")
            self.assertTrue(dashboard["available"])
            self.assertTrue(dashboard["is_demo"])

    def test_other_country_has_no_data(self):
        with patch.dict(os.environ, {}, clear=True):
            main.load_dataset.cache_clear()
            self.assertFalse(main.make_dashboard("US", 2025, 2, "all", "all")["available"])


if __name__ == "__main__":
    unittest.main()
