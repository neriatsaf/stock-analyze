# January backtests: definitions fixed in advance (pre-registration v1, written 24.12.2026, before any January result)

תקציר בעברית: המסמך הזה קובע מראש, לפני שרואים תוצאה, מה בודקים, על אילו שנים, ומה ייחשב "עובד". אחרי שהתוצאות יוצאות לא משנים את ההגדרות. אם משנים, כותבים גרסה חדשה ומסמנים כל תוצאה שנבדקה אחרי השינוי כחקירה ולא כאישור.

## 1. Universe and data
- Universe: S&P 500 members at each month end, 2014-01 to 2026-11, from github.com/fja05680/sp500 (Dec 2026 update), file `sp500-monthly-2014-2026.json` (808 tickers; 500-506 members a month).
- Check against a second source: Wikipedia's current-member "date added" for 182 additions since 2014 agrees on the month in 170 cases. The 12 others are ticker renames (the source lists the ticker traded on each date), one-month timing (effective at the open after a month end), and three 2026 removals the Wikipedia copy still listed (the S&P announcements in the source's notes confirm the removals).
- Prices: Tiingo month-end adjusted closes. Existing cache (today's ~499 largest) plus a new cache for the other members, fetched in January under the free plan (500 new symbols a month), in a fixed seeded random order so a partial fetch is not tilted toward big or surviving companies.
- Coverage requirement: results are reported with the share of member-months that have prices, by year. Below 95% in any year, that year is marked as incomplete in the report.
- Fundamentals: the analyzer's point-in-time filings (`data/edgar-pit`, values as first filed, with filing dates). Members without a file need their CIK (`cik-map.mjs`) and the analyzer's own filings script run on them; until then they are outside the rules test, and the coverage table says how many.

## 2. Periods
- Development: formation months 2015-01 to 2021-12 (technical); formation years 2014 to 2020 (rules and scores).
- Holdout: formation months 2022-01 to 2026-11; formation years 2021 to 2025. Reported once, after the development verdicts are written down.
- Honest limit: the v1 technical run (21.12) already showed per-year results for all years on the biased universe, so the holdout is not fully unseen. Its prices for delisted members are new, though.

## 3. Technical signals (technical-v2.mjs)
Six signals, unchanged from v1: 12-1 momentum, nearness to the 52-week high (month-end), price vs 10-month average, 1-month reversal, monthly RSI(14) oversold, monthly MACD(12,26,9) histogram. Quintiles inside the month's members, equal weight, ties broken by a hash of ticker and month. Holding 1, 3, 6, 12 months with overlapping cohorts. Costs 0/10/20 bps one way. Delisting: base = exit at last price; sensitivity = -30% if down more than 50% over the last 12 months. Market timing (SPY above its 10-month average, else cash at 0%, 10 bps a switch) reported separately.

Primary test (one per signal, six in all): long-short Q5 minus Q1, holding 3 months, 10 bps, base delisting, development period.
A signal "works" only if all of these hold:
1. Development: two-sided p-value of the mean monthly return below its Holm threshold across the six primary tests (familywise 5%; the smallest p must be below 0.05/6 = 0.0083, roughly t >= 2.7 with 80 months).
2. Development: positive in at least 5 of the 7 years.
3. Holdout: same sign, t >= 1.0, and positive in at least 3 of the 5 years.
4. The dist30 sensitivity does not flip the sign in either period.
Everything else (other holdings, costs, top quintile alone) is descriptive and cannot turn a "does not work" into "works".

## 4. Analyzer rules (rules-pit.mjs, with the analyzer's own evalAt unchanged)
Universe: members at December Y. Return: December Y to December Y+1 vs SPY. Comparison: median excess of the group that passed minus the group that failed, inside each year (at least 5 stocks a side), averaged over years.
Primary tests: "passed every check" vs "failed any", and each check that has at least 5 failures in at least 5 development years.
A rule "holds" only if: development mean > 0 with a two-sided p-value (t-distribution, years - 1 degrees of freedom) below its Holm threshold across all primary rule tests (familywise 5%); positive in at least 5 of 7 development years; holdout same sign and positive in at least 3 of 5 years. Rules that do not hold stay in the analyzer only if Neria decides so; the report says which.

## 5. Distress and manipulation scores (scores.mjs; formulas fixed in that file)
- Altman Z'' (book values; 6.56, 3.26, 6.72, 1.05), zones distress < 1.10, safe > 2.60. Financials (SIC 6000-6799) excluded.
- Beneish M, 8 variables, flag M > -1.78; needs every input in both years, otherwise no score. Financials excluded.
- Inputs: point-in-time filings plus `factsextra.mjs` (retained earnings, liabilities, receivables, net PP&E, SG&A as first filed).
Primary tests: distress vs not distress, and M-flag vs no flag, same comparison and same criteria as the rules (expected sign: negative, i.e. flagged stocks do worse). Holm correction across these two.
Report coverage (how many members had each score each year).

## 6. What will not be done
- No new signal, threshold or period chosen after seeing results counts as a confirmation.
- No extra Tiingo accounts or keys to get around the monthly limit. If the 500-symbol budget is not enough, the rest is fetched in February, in the same fixed order.
- Prices are not saved in the repository or shown on the site (Tiingo personal-use terms); only summaries.
