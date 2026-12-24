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
const norm = s => s.toUpperCase().replace(/\/[A-Z ]{1,12}\//g, ' ').replace(/&/g, ' AND ').replace(/\b(INC|CORP|CORPORATION|CO|COMPANY|HOLDINGS?|GROUP|PLC|LTD|LIMITED|THE|NV|SA|AG|LP|LLC|TRUST|INCORPORATED)\b\.?/g, ' ').replace(/[^A-Z0-9]/g, '');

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
// looser name: drop share-class notes in parentheses, a leading "The", and dots between initials
const loose = s => norm(s.replace(/\(.*?\)/g, ' ').replace(/^the\s+/i, '').replace(/\b([A-Z])\.\s*/g, '$1'));
const byLoose = new Map(); for (const [k, v] of byName) { /* keys are already normalized; loose index by prefix */ const p = k.slice(0, 10); const s = byLoose.get(p) || new Set(); for (const c of v) s.add(c + '|' + k); byLoose.set(p, s); }
// word-set key, for SEC names written surname first ("SMITH A O CORP" for "A. O. Smith"); 2-letter initials split
const STOP = new Set(['INC', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'HOLDING', 'HOLDINGS', 'GROUP', 'PLC', 'LTD', 'LIMITED', 'THE', 'NV', 'SA', 'AG', 'LP', 'LLC', 'TRUST', 'INCORPORATED', 'AND', 'DE', 'NEW']);
const wkey = s => s.toUpperCase().replace(/\/[A-Z ]{1,12}\//g, ' ').replace(/\(.*?\)/g, ' ').replace(/&/g, ' ').replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).flatMap(w => /^[A-Z]{2}$/.test(w) && !STOP.has(w) ? w.split('') : [w]).filter(w => !STOP.has(w)).sort().join(' ');
const byWords = new Map(); for (const line of text.split('\n')) { const m = line.match(/^(.*):(\d{10}):\s*$/); if (!m) continue; const k = wkey(m[1]); if (!k) continue; const s = byWords.get(k) || new Set(); s.add(m[2]); byWords.set(k, s); }
const SUBS = process.env.SUBS_DIR || '';   // optional local submissions files (tests): <cik>.json
let last = 0; const sleep = ms => new Promise(r => setTimeout(r, ms));
async function subs(cik) {
  if (SUBS) { const f = path.join(SUBS, cik + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; }
  const w = last + 220 - Date.now(); if (w > 0) await sleep(w); last = Date.now();
  for (let i = 0; i < 3; i++) { const r = await fetch(`https://data.sec.gov/submissions/CIK${cik}.json`, { headers: { 'User-Agent': UA } }); if (r.ok) return r.json(); if (r.status === 404) return null; await sleep(1000 * (i + 1)); }
  return null;
}
// annual reports filed while the company was in the index (6 months before to 18 months after its membership)
async function tenKsIn(cik, start, end) {
  const s = await subs(cik); const f = s && s.filings && s.filings.recent; if (!f) return 0;
  const a = new Date(Date.parse(start) - 183 * 864e5).toISOString().slice(0, 10), b = new Date((end ? Date.parse(end) : Date.now()) + 548 * 864e5).toISOString().slice(0, 10);
  let n = 0; for (let i = 0; i < f.form.length; i++) if (/^10-K/.test(f.form[i]) && f.filingDate[i] >= a && f.filingDate[i] <= b) n++;
  return n;
}
for (const r of todo) {
  const s = byName.get(norm(r.name));
  if (s && s.size === 1) { map[r.t] = { cik: [...s][0], name: r.name, how: 'name-exact' }; continue; }
  let cands = s ? [...s] : [];
  if (!cands.length) { const k = loose(r.name); const hit = byName.get(k); if (hit) cands = [...hit]; else if (k.length >= 10) cands = [...(byLoose.get(k.slice(0, 10)) || [])].filter(x => x.split('|')[1].startsWith(k)).map(x => x.split('|')[0]); if (!cands.length) { const w = byWords.get(wkey(r.name)); if (w) cands = [...w]; } cands = [...new Set(cands)].slice(0, 8); }
  if (cands.length) {
    const sc = []; for (const c of cands) sc.push([c, await tenKsIn(c, r.start, r.end)]);
    sc.sort((p, q) => q[1] - p[1]);
    if (sc[0][1] >= 1 && (sc.length === 1 || sc[1][1] === 0)) { map[r.t] = { cik: sc[0][0], name: r.name, how: s && s.size > 1 ? 'name-exact+10k-dates' : 'name-loose+10k-dates' }; continue; }
    review.push({ t: r.t, name: r.name, start: r.start, end: r.end, candidates: sc }); continue;
  }
  review.push({ t: r.t, name: r.name, start: r.start, end: r.end, candidates: [] });
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'cik-map.json'), JSON.stringify({ upd: new Date().toISOString(), map, review }, null, 0));
const cnt = h => Object.values(map).filter(x => x.how === h).length;
console.log(JSON.stringify({ tickers: rows.length, viaEdgar: cnt('edgar'), viaName: cnt('name-exact'), viaNameAndFilings: cnt('name-exact+10k-dates'), viaLooseNameAndFilings: cnt('name-loose+10k-dates'), toReview: review.length }));
