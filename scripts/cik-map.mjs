// Finds SEC CIK numbers for S&P 500 members of 2014-2026 that have no file in data/edgar (mostly delisted or renamed).
// Runs in GitHub Actions (SEC is free; no Tiingo quota). Needs SEC_UA like edgar.mjs.
// Source: SEC cik-lookup-data.txt (every filer name with its CIK). Match = same normalized company name.
// Output: data/backtest/jan/cik-map.json { ticker: { cik, name, how: 'edgar' | 'name-exact' } } and a list to review.
import fs from 'node:fs';
import path from 'node:path';

const UA = process.env.SEC_UA || '';
const INTERVALS = process.env.BT_INTERVALS || 'data/backtest/jan/sp500-ticker-intervals.csv';
const OUT = process.env.BT_OUT || 'data/backtest/jan';
const LOOKUP = process.env.CIK_LOOKUP || '';   // optional local copy (tests)
const norm = s => s.toUpperCase().replace(/&/g, ' AND ').replace(/\b(INC|CORP|CORPORATION|CO|COMPANY|HOLDINGS?|GROUP|PLC|LTD|LIMITED|THE|NV|SA|AG|LP|LLC|TRUST|INCORPORATED)\b\.?/g, ' ').replace(/[^A-Z0-9]/g, '');

const rows = fs.readFileSync(INTERVALS, 'utf8').trim().split(/\r?\n/).slice(1).map(l => { const m = l.match(/^([^,]+),(.*),(\d{4}-\d{2}-\d{2}),(\d{4}-\d{2}-\d{2})?$/); return m ? { t: m[1].replace(/-/g, '.'), name: m[2].replace(/^"|"$/g, ''), start: m[3], end: m[4] || '' } : null; }).filter(Boolean)
  .filter(r => !r.end || r.end >= '2014-01-01');
const map = {}, todo = [];
for (const r of rows) {
  const f = path.join('data/edgar', r.t + '.json');
  if (fs.existsSync(f)) { const c = JSON.parse(fs.readFileSync(f, 'utf8')); if (c.cik) { map[r.t] = { cik: String(c.cik).padStart(10, '0'), name: r.name, how: 'edgar' }; continue; } }
  todo.push(r);
}
let text;
if (LOOKUP) text = fs.readFileSync(LOOKUP, 'latin1');
else { const r = await fetch('https://www.sec.gov/Archives/edgar/cik-lookup-data.txt', { headers: { 'User-Agent': UA } }); if (!r.ok) { console.log('SEC status', r.status); process.exit(1); } text = Buffer.from(await r.arrayBuffer()).toString('latin1'); }
const byName = new Map();
for (const line of text.split('\n')) { const m = line.match(/^(.*):(\d{10}):\s*$/); if (!m) continue; const k = norm(m[1]); if (!k) continue; const s = byName.get(k) || new Set(); s.add(m[2]); byName.set(k, s); }
const review = [];
for (const r of todo) {
  const s = byName.get(norm(r.name));
  if (s && s.size === 1) map[r.t] = { cik: [...s][0], name: r.name, how: 'name-exact' };
  else review.push({ t: r.t, name: r.name, start: r.start, end: r.end, candidates: s ? [...s] : [] });
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'cik-map.json'), JSON.stringify({ upd: new Date().toISOString(), map, review }, null, 0));
console.log(JSON.stringify({ tickers: rows.length, viaEdgar: Object.values(map).filter(x => x.how === 'edgar').length, viaName: Object.values(map).filter(x => x.how === 'name-exact').length, toReview: review.length }));
