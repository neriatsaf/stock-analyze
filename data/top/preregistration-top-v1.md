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
- A price jump that looks like a split and is not confirmed by a share count left the company out until the next report: 20 companies on 28.12.2026. Fixed in 0.9.39, see below.
- Free cash flow is that of the whole group, while market value is that of the parent company, so companies with a large minority share look cheaper on this part (CF Industries).
- The skipped last month of the trend can be 16 to 45 days, because official prices come twice a month.

## Splits are settled by the company's own notices, 28.12.2026 (0.9.39)
A correction of data. The formula, the weights, the thresholds and the entry gate did not change.
- A sharp move between two prices is first compared with the share counts in the filings, as before. A count now has to match the split within 5% (it was 12%): James Hardie had been taken for a three-for-two split, while it had a merger and an ordinary fall.
- When the counts do not settle it, the company's filings with the SEC from the 130 days before the move are read (8-K with exhibits, 6-K, 10-Q, 10-K, proxy). A split ratio that fits the move: a split. All filings read and no such ratio: an ordinary move. A filing that could not be read, a declared split with no readable ratio, or no filings: the company stays out, and is asked again the next day.
- Settled moves are kept in data/top/splits.json, with the filing that shows the split. A share count that arrives later wins.
- A move seen only in the last close (the locked list) is settled in memory and is not saved, because it comes from the provider's prices.
- A split that companies report in their data and that the price does not show is applied at the day the security identifier changed (Honeywell, one for two on 30.6.2026, on the same day as a spin-off). If the day is not known, the company stays out.
- Check: on 28.12.2026 the notices alone gave the right answer for all 14 splits and 28 falls that share counts had already settled.
- 18 of the 20 companies that were left out are ranked now. Two have no reliable share count for a market value (COKE, MSTR). Both lists hold the same ten companies as before. In the locked list Exelixis and Masco, and Simon and Arch, changed places, because sectors have more companies to compare with. The lists saved earlier that day stay as saved, and the forward record goes on.

Known limits
- Prices are not adjusted for spin-offs, so the trend of a company that spun off a large part looks weaker than the holder's result (Honeywell, DuPont).
- About 20 companies had no usable market value, mostly because the share count is reported by class (Visa, Berkshire Hathaway, Hershey). Fixed in 0.9.40, see below.

## Share counts by class, 28.12.2026 (0.9.40)
A correction of data. The formula, the weights, the thresholds and the entry gate did not change.
- When the bulk data gives no usable market value, the count is read from the company's last report. Each class counts by its earnings per share against the traded class. A class with no right to the profit is not counted, because the reported profit excludes its part too.
- The count is accepted only if it agrees within 20% with a second figure from the same reports (profit of the common holders over earnings per share, or the weighted average count), and is not below the shares held by the public. A depositary share is converted by the ratio in its title.
- 19 of 22 companies are ranked now. Out: Cheniere Partners (part of the profit goes to the general partner), Liberty Media Formula One (its annual figures include a company that was split off) and TKO (no capital spending in the data).
- About 25 more companies are not ranked because their capital spending is not tagged under a usual name (ConocoPhillips, Airbnb, NextEra). This is not new.
- The list also gives up to ten leading companies for each sector, by the same score. The forward record still follows only the main list of ten.
- The ten companies stayed the same. The lists saved earlier that day stay as saved.

Known limit
- In a company where part of the group belongs to partners (Ryan Specialty, Ares, Sunoco), cash flow is of the whole group and the market value is of the traded class, so it looks cheaper on that part. None of them passes the entry rules today.

## Companies with missing data, 29.12.2026 (0.9.41)
Made at the user's request to rank companies whose missing data is not critical. Written before the new ranks were computed. The formula, the weights and the thresholds did not change. The rules below are for both lists and for every sector list.

Order of steps: first the real figure, and only when there is none, the treatment below. Nothing missing is ever counted as an advantage.

Critical, so the company stays out:
- Market value and profit of the common holders: without them there is no price part.
- Operating cash flow and assets (equity for financial and real estate companies): they are the whole profitability part, a third of the score.
- A price from 10 to 13 months ago and a current one: they are the whole trend part.
- Three annual reports in full years: with fewer, the entry rules on lasting profit and cash cannot be checked.
- Known debt, where the debt rule applies: it is a mandatory check in the analyzer, so an unknown debt no longer passes as "not tested".
- An annual report that describes the company as it is today, not older than 500 days.

Real figures now read:
- Capital spending from the cash flow statement in the annual report, when no usual tag has it. The lines are listed by name for each company in data/capex-lines.json, after reading each statement. Counted: purchases of property, equipment, software and rental fleet, development of oil and gas fields, nuclear fuel and refinery turnarounds. Not counted: acquisitions of businesses, of producing fields and of investments, and income from sales. If a listed line is not found in a new report, the figure is missing again.
- Prices of a company that changed its ticker: found by the identifier of the security (CUSIP), also under the old ticker.
- A partnership whose general partner takes part of the profit: market value covers the whole profit (profit divided by earnings per unit, times the price), so price and profit describe the same thing.
- Ares Capital has no industry code at the SEC. It is a lender, so it is ranked with the financial companies.

Treatment when there is no real figure:
- Free cash flow (half of the price part): not critical, because profit is there. The company gets for this half its own profit rank, but not above the middle of its sector. So it never gains from the gap, and a cheap company loses a little. MSCI Quality and the S&P factor scores use only the parts that exist, which would give a cheap company full credit; replacing a gap with the average is the usual choice in research. This rule takes the lower of the two.
- Negative equity of a financial or real estate company: the return on equity has no meaning, so it gets the lowest profitability rank in its sector. The S&P factor scores do the same.
- Price of 12 months ago: when the official files have none within half a month, the nearest one from 10 to 13 months ago is used. The S&P factor scores use the same window.
- Three annual reports and not four: the rule on the number of shares is checked over two years and not three.
A company with one of these gaps says so next to its name.

Sources: MSCI Quality Indexes Methodology (May 2025, Appendix II), S&P DJI Factor Scores Methodology, Freyberger, Hoppner, Neuhierl and Weber, Missing Data in Asset Pricing Panels (2022), Chen and McCoy, Missing Values Handling for Machine Learning Portfolios (2022).
The historical test above did not cover these rules and was not run again.

What came out (added after the computation, no rule was changed because of it)
- 732 of 738 companies are ranked (671 before). 22 got capital spending from their own statement, 6 were found under an old ticker, 9 use the nearest price, 15 have three annual reports, 5 have no free cash flow figure, 4 have negative equity.
- Still out: Ferguson (changed its fiscal year, no full-year report since July 2025), Formula One Group (its annual figures include a company that was split off), Liberty Live and Skydance (no three full years), FedEx Freight and Sunbelt Rentals (trading for less than 10 months).
- Synchrony Financial and Stifel left the list of companies that pass, because their debt is not clear from the reports.
- The entry conditions changed, so both lists start a new forward record. The earlier ones are kept apart.

## Formula v2: ranked by the last four quarters, 29.12.2026 (1.2.0)
Written and committed before any rank was computed with it. The reason is not a result: the analysis itself moved to the last four quarters on the same day, and on 29.12.2026 most annual reports describe a year that ended twelve months ago. The user left the choice to Claude.

What changes: only the period of the filing figures inside the price part and the profitability part.
- When the last four quarters in the filings are newer than the annual report, and were already filed on the day of the list, the figures come from them.
- Profit of the common holders is one figure. Operating cash flow and capital spending are a pair: when one of them is missing for the quarters, both stay annual.
- One period inside each ratio:
  - profit to market value: profit of the four quarters;
  - free cash flow to market value: the cash flow pair, both of the four quarters or both annual;
  - operating cash flow to assets: assets at the end of the same quarter. If they are missing, the whole ratio stays annual;
  - for financial and real estate companies, profit to equity: equity at the end of the same quarter. If it is missing, the whole ratio stays annual.
- A company with no newer quarters is ranked by its annual report, and the list says so next to its name. So does a company where only a part stayed annual.

What does not change: equal weight for price, profitability and trend; ranks inside the sector; the trend (12 months without the last); the market value; the treatment of missing data; the entry rules and their thresholds, on the annual report and again on the last four quarters.

Records: the lists saved until today were made by v1. They move as they are to data/top/history-v1.json, with their own tracking, and get no new lists. For the locked list the old record stays inside the encrypted file. v2 starts new records.

The historical test above was run on v1, on annual figures. It says nothing about v2, and it was not run again.

Known limit: four quarters can hold a large one-off item (research bought and written off, an impairment, a gain on a sale), exactly as a full year can. Nothing is cleaned.

## Entry rule change: the debt rule without large one-off items, 29.12.2026 (1.2.0)
Approved by the user on 29.12.2026, after he was told about seven companies where such an item decides. The full rule is in data/rule-one-off-v1.md and was written before any company was computed with it. It changes only the debt rule among the entry rules, on the annual report and on the last four quarters. The ranking formula v2, its weights and the other entry rules do not change, and profit in the price part is still the reported profit. The entry conditions changed, so both lists start a new forward record; the earlier ones are kept apart. The historical test did not cover it and was not run again.

## Data corrections after an outside check, 30.12.2026 (1.2.0)
Errors in reading the filings were fixed: one-off items, four-quarter figures of a company that was split or reclassified after its annual report, debt due within a year, and the profit of Plains' common unitholders (data/rule-one-off-v1.md, README-v1.2.0.md). The formula, the weights, the entry rules and the thresholds did not change, so the forward record continues. The number of companies that pass (227) and the ten names of the official list were the same before and after.

## Entry rule change: investment banks and brokers like banks, 30.12.2026 (1.2.0)
Approved by the user on 30.12.2026. The full rule is in data/rule-brokers-v1.md. For nine companies filed under code 6211 the debt, cash flow and invested capital rules are replaced by the return on equity rule that banks already have. The ranking formula v2, its weights and the thresholds do not change. The entry conditions changed, so both lists start a new forward record, and the earlier ones are kept apart. The ten names were known to stay the same when the rule was approved.
