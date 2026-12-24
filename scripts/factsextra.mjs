// Pulls the extra annual values the distress and manipulation scores need, from SEC companyfacts (free, no Tiingo quota):
// retained earnings, total liabilities, receivables, net PP&E, SG&A. Each value as FIRST FILED in a 10-K (point in time),
// with its filing date. Runs in GitHub Actions; needs SEC_UA. Reads CIKs from data/backtest/jan/cik-map.json.
// Output: data/backtest/jan/facts-extra/<TICKER>.json { t, cik, years: [{ end, filed, re, liab, rec, ppe, sga }] }, USD millions.
import fs from 'node:fs';
import path from 'node:path';

const UA = process.env.SEC_UA || '';
const OUT = process.env.BT_OUT || 'data/backtest/jan';
const CIKS = JSON.parse(fs.readFileSync(path.join(OUT, 'cik-map.json'), 'utf8')).map;
const FACTS = process.env.FACTS_DIR || '';   // optional local companyfacts files (tests): <cik>.json
const TAGS = {
  re: ['RetainedEarningsAccumulatedDeficit'],
  liab: ['Liabilities'],
  rec: ['AccountsReceivableNetCurrent', 'ReceivablesNetCurrent'],
  ppe: ['PropertyPlantAndEquipmentNet', 'PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetAfterAccumulatedDepreciationAndAmortization'],
  sga: ['SellingGeneralAndAdministrativeExpense']
};
const DURATION = new Set(['sga']);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function facts(cik) {
  if (FACTS) { const f = path.join(FACTS, cik + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; }
  const w = last + 220 - Date.now(); if (w > 0) await sleep(w); last = Date.now();
  for (let i = 0; i < 3; i++) { const r = await fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, { headers: { 'User-Agent': UA } }); if (r.ok) return r.json(); if (r.status === 404) return null; await sleep(1000 * (i + 1)); }
  return null;
}
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
// first-filed 10-K value for each fiscal year end, for the first tag in the list that has one
export function extract(cf) {
  const g = cf && cf.facts && cf.facts['us-gaap']; if (!g) return [];
  const years = {};
  for (const [k, tags] of Object.entries(TAGS)) {
    for (const tag of tags) {
      const u = g[tag] && g[tag].units && g[tag].units.USD; if (!u) continue;
      const rows = u.filter(x => /^10-K/.test(x.form) && x.fp === 'FY' && (!DURATION.has(k) || (x.start && days(x.start, x.end) > 330 && days(x.start, x.end) < 400)));
      const firstBy = {};
      for (const x of rows) { const cur = firstBy[x.end]; if (!cur || x.filed < cur.filed) firstBy[x.end] = x; }
      let any = false;
      for (const [end, x] of Object.entries(firstBy)) { const y = years[end] ||= { end }; if (y[k] == null) { y[k] = x.val / 1e6; y.filed = !y.filed || x.filed < y.filed ? x.filed : y.filed; any = true; } }
      if (any) break;
    }
  }
  return Object.values(years).sort((a, b) => a.end < b.end ? -1 : 1);
}
if (!process.env.BT_NO_RUN) {
  const dir = path.join(OUT, 'facts-extra'); fs.mkdirSync(dir, { recursive: true });
  let n = 0, miss = 0;
  for (const [t, v] of Object.entries(CIKS)) {
    const f = path.join(dir, t.replace(/[^A-Z0-9.]/g, '') + '.json'); if (fs.existsSync(f) && !process.env.FORCE) continue;
    const cf = await facts(v.cik); const ys = extract(cf);
    if (!ys.length) { miss++; continue; }
    fs.writeFileSync(f, JSON.stringify({ t, cik: v.cik, unit: 'USD millions, first filed in a 10-K', years: ys })); n++;
  }
  console.log(`facts-extra written ${n}, none found ${miss}`);
}
