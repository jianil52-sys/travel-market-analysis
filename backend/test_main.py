import os
import unittest
from unittest.mock import patch
from fastapi import HTTPException
import main


class DashboardTests(unittest.TestCase):
    def test_unconfigured_service_never_serves_demo(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(HTTPException) as exc:
                main.health()
            self.assertEqual(exc.exception.status_code, 503)

    def test_missing_values_never_become_totals(self):
        rows = [(2025, 2, "ALL", 10980700, 3, False), (2025, 2, "OUT", 3092187, 3, False)]
        result = main.present(2025, 2, "CN", rows, {"CN": "中国"})
        self.assertIsNone(result["inbound_visitors"])
        self.assertIsNone(result["city_visits"])
        self.assertIsNone(result["attraction_admissions"])
        self.assertEqual(result["outbound_visitors"], 3092187)
        self.assertFalse(result["is_demo"])

    def test_country_and_annual_scope(self):
        self.assertFalse(main.make_dashboard("US", 2025, 2, "all", "all")["available"])
        with self.assertRaises(HTTPException):
            main.make_dashboard("JP", 2025, 2, "all", "tokyo")
        result = main.present(2025, 0, "ALL", [(2025, 0, "ALL", 42683301, 12, False),
                                              (2025, 0, "OUT", 14731615, 12, False)], {})
        self.assertEqual(result["period_key"], "2025")
        self.assertIsNone(result["inbound_yoy_pct"])

    def test_incomplete_quarter(self):
        result = main.present(2026, 4, "ALL", [(2026, 4, "ALL", None, 2, True)], {})
        self.assertIsNone(result["inbound_visitors"])
        self.assertIsNone(result["outbound_visitors"])
        self.assertIn("2/3", result["inbound_reason"])

    def test_compare_same_market_and_quarter(self):
        rows = [(2025, 2, "CN", 2353279, 3, False), (2024, 2, "CN", 1744780, 3, False),
                (2025, 2, "ALL", 10980700, 3, False)]
        result = main.present(2025, 2, "CN", rows, {"CN": "中国"})
        self.assertEqual(result["inbound_yoy_pct"], 34.9)
        self.assertEqual(result["markets"][0]["share_pct"], 21.4)
        self.assertIsNone(result["outbound_yoy_pct"])
