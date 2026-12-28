# Top-stocks ranking: definitions fixed before any result (v1, 28.12.2026)

Written before any historical or current ranking was computed. Neria's request: rank by what comes closest to predicting a rise, taking price into account.

## Formula
Each company gets three ranks from 0 to 1 inside its sector (Fama-French 12 groups from the SEC industry code; a group with under 5 companies joins "Other"; ties share the mean rank). Final score = plain average of the three. No weights are tuned.
1. Price: average of the rank of earnings / market value and the rank of free cash flow / market value (last annual report). Financial and real estate companies (SIC 6000-6999): earnings / market value only.
2. Quality: operating cash flow / total assets. Financial and real estate companies: net income / equity (equity must be positive).
3. Trend: price change over 12 months without the last one, P(t-1)/P(t-12).
Ranks are computed among every company with all three values. Then a company can enter the list only if it fails none of the analyzer's numeric rules (evalAt in scripts/backtest.mjs, at least 4 rules tested). One share class per company.

Reasons for the changes from the suggested starting point: the analyzer's score is used as a gate and not as part of the average, because everyone who passes the gate has the same score. Operating cash flow / assets replaces gross profit because it exists for all companies in the data (gross profit is tagged by 284 of 738), and cash-based profitability has support in published research (Ball, Gerakos, Linnainmaa, Nikolaev 2016).

## Prices
Live: official closing prices in the SEC fails-to-deliver files, published twice a month, about 2 to 6 weeks old. To mirror this, the test uses prices up to the end of month t-1 for all three parts, and the holding period starts at the end of month t.

## Historical test (one run)
- S&P 500 members at the end of month t, t = 2015-01 to 2026-10. Reports by filing date (as first filed where available). Market value = last filed public float times the price change since (the live version uses shares times price).
- Monthly rebalancing, equal weights, cost 0.10% of every amount traded (one way).
- PRIMARY: top fifth of eligible companies by score, minus the equal-weight average of all scored companies, monthly, after costs. Two-sided t test (Newey-West, 3 lags), p < 0.05, AND the same sign in 2015-2020 and 2021-2026.
- Secondary, description only: top 10 minus SPY; top 10 minus the average of all scored; top fifth minus SPY; bottom fifth of eligible; top 10 held 12 months (overlapping); each of the three parts alone; year by year; largest fall.
- Power is reported as the smallest yearly gap detectable with 80% chance.
- These years were already examined for other rules, so this is not a clean test. No change of formula after the result: whatever it shows, the formula stays, and the forward record is the clean test.

## Forward record (starts 28.12.2026)
- Every day's list is saved with its date. Measured cohort: the first list of every calendar month (the first cohort is the list of the start date).
- Bought at equal weights at the first half-month price point after the list date, compared with SPY over the same points, prices without dividends on both sides (SPY pays about 1.2% a year). Reported after 1, 3, 6 and 12 months.
- No conclusion before 24 monthly cohorts have a 12-month result.

## Notes added after the test (28.12.2026)
- Correction of data, not of the formula: for about 16 companies the profit field includes the minority share (CF Industries, Simon Property). The live list uses earnings per share times shares when that is more than 5% lower. The historical test ran before this correction.
- Not corrected, by design: one-time gains stay in the profit (Simon Property 2025 includes a non-cash gain of 2.9 billion dollars).
