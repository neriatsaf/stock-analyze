# Technical-signal backtest, v1 (for the app thread to add and run)

Files here:
- technical.mjs  -> copy to scripts/technical.mjs
- technical.yml  -> copy to .github/workflows/technical.yml
Run: workflow "technical" with cache = the run id of the full price cache (50726113693 per the app notes).
Output: data/backtest/technical/results.json (summaries only, no prices, no single-stock returns).

Signals (quintiles each month, equal weight, vs SPY): mom12_1, high52 (month-end approx), ma10, rev1, rsi14_low (monthly), macd_hist (monthly), plus SPY 10-month-average timing and two combos within the analyzer's passers (picks.json).
Holding 1/3/6/12 months (overlapping cohorts). Costs 0/10/20 bps one way on traded weight. Per-year results, t-stats, random-portfolio check for the top quintile.
Tested locally on synthetic data: random walk gives ~0; planted momentum is detected; 702 look-ahead checks (changing future prices) left every signal unchanged.
Caveats: survivorship (today's largest 499), month-end closes only, last (partial) month dropped, cash earns 0% in timing.
