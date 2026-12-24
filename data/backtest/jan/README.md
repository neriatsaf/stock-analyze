# January backtests without survivorship bias: setup (v1, 24.12.2026)

Prepared by the technical-analysis thread. Nothing here touches the site or the analyzer code. The app thread installs and runs it.

## Install (copy into the repo)
- `pit.mjs, technical-v2.mjs, rules-pit.mjs, scores.mjs, tiingo-map.mjs, cik-map.mjs, factsextra.mjs` -> `scripts/`
- `jan.yml` -> `.github/workflows/jan.yml`
- `sp500-monthly-2014-2026.json, sp500-ticker-intervals.csv` -> `data/backtest/jan/`
- `preregistration-v1.md` -> `data/backtest/jan/` (fixed definitions; commit it before any January result)

`rules-pit.mjs` imports `evalAt` from `scripts/backtest.mjs` unchanged.

## Order of runs (workflow "jan", input mode)
1. `keepalive` now and again every few days until January: GitHub deletes an Actions cache that is not used for 7 days. If the original price cache (tiingo-prices-v1-50726113693) is deleted, refetching its ~499 symbols would use the whole January quota. No requests are made.
2. `map` (any time, no Tiingo quota): maps every member to a Tiingo series using Tiingo's public ticker list; writes `tiingo-map-report.json` with how many members are not in Tiingo and their share of member-months.
3. `cik`, then `facts` (any time, SEC only): CIKs for members without a data/edgar file, and the extra filing values for the distress and manipulation scores.
4. `fetch` from 1.1.2027: new prices only for members not in any cache, at most 450 new symbols (input), 50 an hour, in a fixed shuffled order. Re-run until `left=0`. Local estimate: about 370 symbols are missing, so one month should be enough.
5. `run`: writes `technical-v2-results.json` and `rules-pit-results.json` (summaries only).

## Open items for the app thread
- Delisted and renamed members need fundamentals in `data/edgar-pit` for the rules test. `edgar.mjs` finds CIKs from SEC's current ticker file, which has no delisted companies. Suggested: let `edgar.mjs` take CIKs from `data/backtest/jan/cik-map.json` (made by `cik-map.mjs`; uncertain matches are listed under `review`). Your call.
- If the daily update or any other job starts using Tiingo in January, it shares the same 500-symbol budget.

## Tested here
- Synthetic prices: random walk gives about zero; a planted momentum effect is found in development and holdout; membership filter keeps non-members out; delisting handling; tie key deterministic; Z'' and M formulas against hand values; first-filed extraction and CIK name matching on small fixtures; Tiingo fetch path with a mocked server (budget cap and ledger).
- Real repo data: `rules-pit.mjs` with the real point-in-time filings and random prices runs end to end (coverage of rules rows about 55% in 2014 before delisted fundamentals are added). With random prices, 1 of 15 comparisons reached |t| > 2.3: this is why the pre-registration uses a Holm correction.
- Not tested: real Tiingo and SEC responses (both hosts are blocked from this sandbox).
Tests: `tests/` (gen.mjs, gen2.py, unit2.mjs, sc.mjs, mockfetch.mjs).
