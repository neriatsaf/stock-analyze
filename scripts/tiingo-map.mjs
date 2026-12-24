// Maps every S&P 500 member (2014-01..2026-11) to a Tiingo price series and, with FETCH=1, fetches the missing ones.
// Runs in GitHub Actions. Steps:
//   1. reads Tiingo's public list of supported tickers (supported_tickers.csv, unzipped by the workflow; no API quota used)
//   2. for each index ticker, finds the Tiingo entry whose dates overlap its membership; if none, tries a later ticker of
//      the same company (rename) from sp500-ticker-intervals.csv
//   3. DRY run (default): writes data/backtest/jan/tiingo-map.json and a coverage report, makes NO price requests
//   4. FETCH=1: requests monthly prices only for tickers with no file in the old cache or the new one, in a fixed
//      shuffled order (seeded, so no size or survival ordering), up to MAX_SYMBOLS new symbols per calendar month
//      (ledger kept in data/backtest/jan/tiingo-ledger.json). Free plan: 500 unique symbols a month, 50 requests an hour.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const META = process.env.TIINGO_META || '.cache/tiingo-meta/supported_tickers.csv';
const MEMBERS = process.env.BT_MEMBERS || 'data/backtest/jan/sp500-monthly-2014-2026.json';
const INTERVALS = process.env.BT_INTERVALS || 'data/backtest/jan/sp500-ticker-intervals.csv';
const OLD = process.env.BT_PRICES || '.cache/prices', NEW = process.env.BT_PRICES_PIT || '.cache/prices-pit';
const OUT = process.env.BT_OUT || 'data/backtest/jan';
const LEDGER = path.join(OUT, 'tiingo-ledger.json');
const MAX = Number(process.env.MAX_SYMBOLS || 450);       // leave a margin under 500
// GAP: 76 s between requests fits the free plan (50 an hour). A paid plan allows far more; set PX_GAP_MS (e.g. 1000).
const BUDGET = Number(process.env.PX_MINUTES || 330) * 60000, GAP = Number(process.env.PX_GAP_MS || 76000);
const KEY = process.env.TIINGO_KEY;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const csv = f => { const [h, ...rows] = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/); const H = h.split(','); return rows.map(r => { const c = r.split(','); return Object.fromEntries(H.map((k, i) => [k, c[i] ?? ''])); }); };
const tFile = t => t.replace(/[^A-Z0-9.\-]/g, '');
const tiingoSym = t => t.replace(/\./g, '-').toLowerCase();

// membership interval per index ticker (first and last member month)
const M = JSON.parse(fs.readFileSync(MEMBERS, 'utf8')).months;
const span = {};
for (const [ym, list] of Object.entries(M)) for (let t of list) { t = t.replace(/-/g, '.'); const s = span[t] ||= { from: ym, to: ym, months: 0 }; if (ym < s.from) s.from = ym; if (ym > s.to) s.to = ym; s.months++; }

// Tiingo entries by ticker
const meta = {};
for (const r of csv(META)) {
  if (r.assetType && r.assetType !== 'Stock') continue;
  if (r.priceCurrency && r.priceCurrency !== 'USD') continue;
  (meta[r.ticker.toUpperCase().replace(/-/g, '.')] ||= []).push({ start: (r.startDate || '').slice(0, 7), end: (r.endDate || '').slice(0, 7), ex: r.exchange });
}
const overlapM = (a, b) => { const s = a.from > b.start ? a.from : b.start, e = a.to < b.end ? a.to : b.end; return s && e && s <= e ? (Number(e.slice(0, 4)) * 12 + Number(e.slice(5))) - (Number(s.slice(0, 4)) * 12 + Number(s.slice(5))) + 1 : 0; };

// renames: same company, an interval that starts within 7 days of this one's end
const iv = csv(INTERVALS);
const normName = s => s.toLowerCase().replace(/\b(inc|corp|corporation|co|company|holdings|group|plc|ltd|the)\b/g, '').replace(/[^a-z]/g, '');
const later = {};
for (const a of iv) if (a.end_date) for (const b of iv) if (b.ticker !== a.ticker && b.start_date && Math.abs(Date.parse(b.start_date) - Date.parse(a.end_date)) <= 7 * 864e5 && normName(b.company).slice(0, 6) === normName(a.company).slice(0, 6)) later[a.ticker.replace(/-/g, '.')] = b.ticker.replace(/-/g, '.');

const map = {}, ambiguous = [], none = [], valid = {};
// the price API answers a ticker with its most recent listing; when a ticker was used by more than one company,
// prices are kept only inside that listing's dates (valid), so an older company never gets the newer one's prices
const latest = list => list.slice().sort((a, b) => (b.end || '9999') < (a.end || '9999') ? -1 : (b.end || '9999') > (a.end || '9999') ? 1 : b.start < a.start ? -1 : 1)[0];
for (const [t, s] of Object.entries(span)) {
  const c = (meta[t] || []).map(e => ({ ...e, ov: overlapM(s, e) })).filter(e => e.ov > 0).sort((a, b) => b.ov - a.ov);
  if (c.length) { map[t] = t; if ((meta[t] || []).length > 1) { ambiguous.push(t); const L = latest(meta[t]); valid[t] = { from: L.start, to: L.end || '9999-12' }; } continue; }
  let u = later[t], hops = 0; while (u && !(meta[u] || []).length && hops++ < 3) u = later[u];
  if (u && (meta[u] || []).length) { map[t] = u; if (meta[u].length > 1) { const L = latest(meta[u]); valid[t] = { from: L.start, to: L.end || '9999-12' }; } continue; }
  none.push(t);
}
const inCache = t => [OLD, NEW].some(d => { const p = path.join(d, tFile(t) + '.json'); return fs.existsSync(p) && fs.statSync(p).size > 2; });
const todoAll = [...new Set(Object.values(map))].filter(t => !inCache(t));
// fixed shuffled order (seeded), so a split over two months does not favor big or surviving companies
const order = todoAll.map(t => [crypto.createHash('sha1').update('jan2027|' + t).digest().readUInt32BE(0), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
// member-months that the current files plus a full fetch would cover
const totalMM = Object.values(span).reduce((s, x) => s + x.months, 0);
const mmOf = list => list.reduce((s, t) => s + (span[t] ? span[t].months : 0), 0);
const report = { upd: new Date().toISOString(), indexTickers: Object.keys(span).length, mapped: Object.keys(map).length, viaLaterTicker: Object.entries(map).filter(([a, b]) => a !== b).length, ambiguous: ambiguous.length, notInTiingo: none.length, notInTiingoMemberMonthsShare: Math.round(mmOf(none) / totalMM * 1000) / 1000, toFetch: order.length, notInTiingoList: none, ambiguousList: ambiguous };
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'tiingo-map.json'), JSON.stringify({ upd: report.upd, map, valid }, null, 0));
fs.writeFileSync(path.join(OUT, 'tiingo-map-report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ ...report, notInTiingoList: undefined, ambiguousList: undefined }));

if (process.env.FETCH === '1') {
  if (!KEY) { console.log('TIINGO_KEY missing'); process.exit(1); }
  const month = new Date().toISOString().slice(0, 7);
  const led = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : {};
  const used = new Set(led[month] || []);
  fs.mkdirSync(NEW, { recursive: true });
  const t0 = Date.now(); let last = 0, got = 0, stop = false;
  for (const t of order) {
    if (used.size >= MAX) { console.log('monthly symbol budget reached', used.size); break; }
    if (Date.now() - t0 + GAP > BUDGET) break;
    const w = last + GAP - Date.now(); if (w > 0) await sleep(w); last = Date.now();
    used.add(t);
    try {
      const r = await fetch(`https://api.tiingo.com/tiingo/daily/${encodeURIComponent(tiingoSym(t))}/prices?startDate=2013-01-01&resampleFreq=monthly&format=json`, { headers: { Authorization: `Token ${KEY}`, 'Content-Type': 'application/json' } });
      if (r.status === 404) { fs.writeFileSync(path.join(NEW, tFile(t) + '.json'), '{}'); continue; }
      if (r.status === 429 || r.status === 401 || r.status === 403) { console.log('tiingo status', r.status, (await r.text()).slice(0, 300)); stop = true; break; }
      if (!r.ok) { console.log('tiingo status', r.status, 'for', t); continue; }
      const a = await r.json(), m = {};
      for (const x of Array.isArray(a) ? a : []) if (x.date && x.adjClose > 0) m[x.date.slice(0, 7)] = x.adjClose;
      fs.writeFileSync(path.join(NEW, tFile(t) + '.json'), JSON.stringify(m)); got++;
    } catch (e) { console.log('tiingo error', t, e && e.message); }
  }
  led[month] = [...used]; fs.writeFileSync(LEDGER, JSON.stringify(led));
  const left = order.filter(t => !inCache(t)).length;
  console.log(`fetched ${got}, used this month ${used.size}, left ${left}${stop ? ', stopped by Tiingo' : ''}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `left=${left}\nstopped=${stop}\n`);
}
