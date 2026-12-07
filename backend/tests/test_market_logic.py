import unittest
from datetime import date

from app.main import _factor_scores, _historical_metrics


class RankingTests(unittest.TestCase):
    def test_missing_factors_are_neutral_and_explicitly_estimated(self):
        scores, estimated = _factor_scores({}, [])

        self.assertEqual(scores["overall"], 50.0)
        self.assertTrue(estimated)
        self.assertIn("valuation", estimated)
        self.assertIn("momentum", estimated)
        self.assertIn("risk_adjusted_returns", estimated)

    def test_supplied_fundamentals_produce_bounded_scores(self):
        fundamentals = {
            "revenueGrowth": 0.2,
            "earningsGrowth": 0.3,
            "profitMargins": 0.2,
            "freeCashflow": 8_000_000_000,
            "returnOnEquity": 0.25,
            "debtToEquity": 40,
            "trailingPE": 20,
            "priceToSalesTrailing12Months": 5,
            "enterpriseToEbitda": 15,
            "recommendationMean": 1.8,
            "beta": 1.1,
        }
        scores, estimated = _factor_scores(fundamentals, [100 + index for index in range(30)])

        self.assertGreater(scores["overall"], 50)
        self.assertTrue(all(0 <= score <= 100 for score in scores.values()))
        self.assertNotIn("valuation", estimated)
        self.assertNotIn("momentum", estimated)
        self.assertNotIn("technical_analysis", estimated)

    def test_best_case_factor_scores_stay_within_the_0_to_100_scale(self):
        fundamentals = {
            "revenueGrowth": 0.8,
            "earningsGrowth": 0.9,
            "profitMargins": 0.5,
            "freeCashflow": 8_000_000_000,
            "returnOnEquity": 0.7,
            "debtToEquity": 0,
            "trailingPE": 12,
            "priceToSalesTrailing12Months": 2,
            "enterpriseToEbitda": 6,
            "recommendationMean": 1,
            "beta": 1,
        }
        scores, _ = _factor_scores(fundamentals, [100 * 1.01**day for day in range(260)])

        self.assertGreaterEqual(scores["overall"], 0)
        self.assertLessEqual(scores["overall"], 100)


class BacktestMetricTests(unittest.TestCase):
    def test_drawdown_and_total_return_use_the_full_equity_curve(self):
        metrics = _historical_metrics(
            [100.0, 120.0, 90.0, 110.0],
            [date(2023, 12, 29), date(2024, 1, 2), date(2024, 1, 3), date(2024, 1, 4)],
        )

        self.assertEqual(metrics["total_return"], 0.1)
        self.assertEqual(metrics["maximum_drawdown"], -0.25)
        self.assertEqual(len(metrics["annual_returns"]), 2)


if __name__ == "__main__":
    unittest.main()
