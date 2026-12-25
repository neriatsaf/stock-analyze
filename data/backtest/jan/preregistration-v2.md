# Do high-score companies fall less than low-score companies in the same sector? (pre-registration v2, written 25.12.2026 before any result)

תקציר בעברית: בדיקה אחת, מוגדרת מראש: האם חברות עם ציון גבוה בכללי המנתח נופלות פחות, בשנה שאחרי, מחברות עם ציון נמוך מאותו ענף. מדד ראשי אחד, כלל הצלחה אחד, ועוצמת הבדיקה מחושבת לפני ההרצה. התוצאה קובעת מה מותר לכתוב באתר על הגנה מירידות: רק אם היא עוברת, אפשר להציע משפט זהיר, וההחלטה של נריה.

## What the result decides
- Passes: the site may say, in careful words that Neria approves, that in 2015-2025 S&P 500 companies with a high score fell less within their sector in the following year. No claim about returns.
- Fails: the score stays described as a description of the business's financial condition, with no hint that it reduces market risk.

## Data (existing only)
- Universe: S&P 500 members at the end of each December, formation years 2015 to 2025 (2014 left out: rules coverage 35%). Companies that later left the index are included where they have prices and filings.
- Prices: the existing Tiingo month-end adjusted closes (total return: splits and dividends), caches from 21.12 and 24.12. No new fetch, no TIINGO_KEY_2.
- Filings: data/edgar-pit (as first filed, by filing date), then data/edgar; the analyzer's own evalAt in scripts/backtest.mjs, unchanged.

## Score
- Score = share of the numeric rules that evalAt applied to the company in that year (`tested`) and that it passed (not in `fails`). Banks and REITs are scored without the rules evalAt does not apply to them (liquidity, debt), as evalAt already does. Companies with fewer than 4 applicable rules are left out.
- Limit: the site's business questions (answered by Claude on the Claude page) have no history and are not part of this score.

## Sector
- Source: the SEC SIC code in the company's filings (data/edgar files), mapped to the 12 Fama-French industries (Ken French's 12-industry SIC ranges). Companies without a SIC code are left out.
- A sector-year counts only with at least 9 companies (3 per third). Smaller sector-years are skipped and counted in the report.
- Thirds: rank by score, ties broken by a hash of ticker and year (pit.mjs tieKey); top third = the highest-ranked floor(n/3), bottom third = the lowest floor(n/3).

## Primary measure (one)
- Maximum drawdown in the 12 months after formation: from the December close of year Y to the December close of Y+1, the largest fall from a running peak to a later trough, on month-end total-return prices (a fall and recovery inside one month is missed). For formation 2025 the window ends in November 2026 (11 months).
- If a price series ends inside the window (delisting), the drawdown is measured up to its last price.
- Gap in a sector-year = median drawdown of the top third minus median drawdown of the bottom third. Drawdowns are negative, so a positive gap means high-score companies fell less.
- Year value = mean of the sector gaps that year (each counted sector equal weight). Result = mean of the 11 year values.

## Success rule (all must hold)
1. Two-sided one-sample t-test of the 11 year values, p < 0.05 (t-distribution, 10 degrees of freedom; |t| > 2.228).
2. Same sign in the mean of formation years 2015-2020 and in the mean of 2021-2025.
3. Not carried by the 2020 crash alone: the mean without formation year 2019 (holding year 2020) keeps the same sign.

## Power (worked out before running)
- The test has 11 yearly values. By simulation (40,000 runs, normal yearly values), power of the full rule: 32% if the true gap is half the year-to-year standard deviation, 56% at 0.7, 77% at 0.9, 85% at 1.0, 95% at 1.2. So the test reliably detects (80%) only a gap of about 0.94 standard deviations or more. After the run, the report states the observed standard deviation and the smallest gap this means in percentage points.

## Secondary, descriptive only (cannot make the result pass)
- Share of companies with a drawdown of 30% or more, top third vs bottom third, by year.
- The same gap with mean instead of median.

## Sanity check: size and beta
- Size: market value at formation (evalAt's mcap). Beta: monthly beta against SPY over the 60 months before formation (at least 24).
- Report the median size and beta of the top and bottom thirds.
- Control: each year, a cross-sectional regression of drawdown on score, log size, beta and sector dummies; the score coefficient's mean over 11 years with its t-statistic. This tells whether the score measures more than "big, low-beta companies"; it does not change the pass/fail of the primary rule.

## Honest limits
- These years were already seen in the return tests (21.12 and 24.12), so this is not a fully fresh holdout.
- Month-end prices miss falls and recoveries inside a month.
- Coverage: rules 86-97% of members a year with prices; 47 tickers without prices; 39 companies without a confirmed CIK.
