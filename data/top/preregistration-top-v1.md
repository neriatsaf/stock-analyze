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
- Correction of data, not of the formula: for 37 companies in their latest year the profit field includes the share of minority owners (CF Industries, Simon Property) or preferred dividends. The live list uses earnings per share times shares when that is more than 5% lower, beyond the rounding of earnings per share. The historical test ran before this correction.
- Not corrected, by design: one-time gains stay in the profit (Simon Property 2025 includes a non-cash gain of 2.9 billion dollars).

## Price source variant, added 28.12.2026 (0.9.37)
- The formula, the gate and the companies stay as registered. Only the price source differs, by the user's choice.
- Locked list (data/top/fresh.json): market value and the split-adjusted price ratio use the last official close from Tiingo instead of the SEC files, so the trend is measured up to the last close and still leaves out the most recent month, as defined above.
- It is encrypted with the user's own provider key. No provider prices and no ranking from them are readable in this repository.
- It has its own forward record, inside the same encrypted file, starting 28.12.2026, measured with the same rules. The two records are never merged, and neither replaces the other.
- No second historical test was run for it. The historical test used prices one month old, so it says nothing about the difference between the two price sources.
- Seven maker companies with a finance arm (Deere, Caterpillar, Paccar, GM, Ford, CNH, Harley-Davidson) skip the debt and liquidity rules in a profitable year, as in the analyzer since 0.9.35.

## Corrections and one change of the entry gate, 28.12.2026 (0.9.38)
Corrections of data and code after an outside review. The formula, the weights and the thresholds did not change.
- Profit of the common holders is read from the filings (net income available to common holders, or net income minus preferred dividends and the minority share) and no longer estimated from earnings per share. Still applied only when the gap is over 5%. This replaces the note above about 37 companies: it now changes 48.
- The two cash rules compare cash flow with the profit of the whole group, including the minority share.
- One share class per company is chosen before ranking and not after it. No company in the data has two classes today.
- A saved daily list is never overwritten. A company with no price at a point is measured at its last price, and is no longer left out.
- The last close is chosen by trading date. A price is used only if the provider's own date for the company is the same trading day as for SPY.

Change of the entry gate, made at the user's choice on 28.12.2026, after a review showed that Alkermes and Allison pass on their 2025 reports and fail on their third quarter of 2026. It was not tuned to any past result.
- A company must also fail none of the same numeric rules, with the same thresholds, on its last four reported quarters and its latest balance sheet (full year, plus this year to date, minus the same period last year). These figures replace the latest annual row. The risk factor rule is yearly and is not repeated.
- A rule whose figures were not reported in the quarter is not tested and does not fail the company. Quarterly debt comes from tagged items only, so it is tested only where the same items give the right debt in the annual report.
- A company without quarterly figures is tested on its annual report only, and the list says so next to it.
- The ranking itself still uses annual figures only.
- The historical test above does not cover this gate and was not run again.
- Both lists start a new forward record on 28.12.2026. The lists saved earlier that day, under the old gate, stay in a separate closed record (prev in history.json). No results of the two are merged.

Known limits
- Historical test: about 12% of index members had no price in 2015, and a company that left the market got a return of 0% in its last month. Both can flatter the result. It also ran before the profit corrections and without the finance-arm exception.
- A price jump that looks like a split and is not confirmed by a share count leaves the company out until the next report. On 28.12.2026 this left out 20 companies, some of them only after an ordinary fall of about 30%.
- Free cash flow is that of the whole group, while market value is that of the parent company, so companies with a large minority share look cheaper on this part (CF Industries).
- The skipped last month of the trend can be 16 to 45 days, because official prices come twice a month.
