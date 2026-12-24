// Lists S&P 500 December members (2014-2025) that have no data/edgar-pit or data/edgar file, with their CIK from
// data/backtest/jan/cik-map.json, for edgar.mjs to fetch. Usage:
//   import { janFilingsList } from './jan-filings-list.mjs'; const want = janFilingsList(); // [{ t, cik }]
//   node scripts/jan-filings-list.mjs   (prints the count and the tickers)
import fs from 'node:fs';
import path from 'node:path';
export function janFilingsList(dir = 'data/backtest/jan') {
  const U = JSON.parse(fs.readFileSync(path.join(dir, 'sp500-monthly-2014-2026.json'), 'utf8')).months;
  const cm = JSON.parse(fs.readFileSync(path.join(dir, 'cik-map.json'), 'utf8')).map;
  const pm = fs.existsSync(path.join(dir, 'tiingo-map.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'tiingo-map.json'), 'utf8')).map : {};
  const have = t => t && ['data/edgar-pit', 'data/edgar'].some(d => fs.existsSync(path.join(d, t + '.json')));
  const dec = new Set(); for (let y = 2014; y <= 2025; y++) for (const t of U[`${y}-12`] || []) dec.add(t.replace(/-/g, '.'));
  return [...dec].sort().filter(t => !have(t) && !have(pm[t]) && cm[t]).map(t => ({ t, cik: cm[t].cik }));
}
if (process.argv[1] && process.argv[1].endsWith('jan-filings-list.mjs')) { const l = janFilingsList(); console.log(l.length, l.map(x => x.t).join(' ')); }
