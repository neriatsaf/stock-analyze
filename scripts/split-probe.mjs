// זמני: איסוף ראיות גולמיות לפיצולים מהרשות
import fs from 'node:fs';
const UA = process.env.SEC_UA, S = JSON.parse(fs.readFileSync('data/top/px.json')), out = { tag: {}, co: {} };
const get = async (u, txt) => { const r = await fetch(u, { headers: { 'User-Agent': UA } }); await new Promise(z => setTimeout(z, 130)); if (!r.ok) { return r.status; } return txt ? r.text() : r.json(); };
const cik = {}, by = {}; for (const f of fs.readdirSync('data/edgar')) if (/^[A-Z.]+\.json$/.test(f)) { const c = JSON.parse(fs.readFileSync('data/edgar/' + f)); if (c.cik) { cik[c.t] = Number(c.cik); (by[Number(c.cik)] = by[Number(c.cik)] || []).push(c.t); } }
for (const tag of ['StockholdersEquityNoteStockSplitConversionRatio1', 'StockholdersEquityNoteStockSplitConversionRatio']) for (const y of [2025, 2026]) for (const p of [`CY${y}`, ...[1, 2, 3, 4].flatMap(q => [`CY${y}Q${q}`, `CY${y}Q${q}I`])]) for (const un of ['pure']) {
  const r = await get(`https://data.sec.gov/api/xbrl/frames/us-gaap/${tag}/${un}/${p}.json`); if (typeof r === 'number') { out.tag[tag + un + p] = r; continue; }
  for (const x of r.data) for (const t of by[x.cik] || []) (out.tag[t] = out.tag[t] || []).push([x.start || '', x.end, x.val, p]);
}
const T = 'BE DT INTC SNDK SNAP STRL VG CHTR DOCN IBKR MSTR MOD RDDT NOW ALNY CVNA DKS COKE SITM SF FIX HNGE HON APG NFLX MLI'.split(' ');
for (const t of T) {
  const o = out.co[t] = { cik: cik[t] }, C = String(cik[t]).padStart(10, '0'), sub = await get(`https://data.sec.gov/submissions/CIK${C}.json`); if (typeof sub === 'number') { o.sub = sub; continue; }
  const F = sub.filings.recent, js = (S.jumps[t] || []).map(j => [j[0].replace(/(....)(..)(..)/, '$1-$2-$3'), j[1]]);
  const facts = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${C}.json`); if (typeof facts !== 'number') { o.f = {}; for (const [ns, k, u] of [['us-gaap', 'WeightedAverageNumberOfDilutedSharesOutstanding', 'shares'], ['us-gaap', 'WeightedAverageNumberOfSharesOutstandingBasic', 'shares'], ['us-gaap', 'CommonStockSharesOutstanding', 'shares'], ['dei', 'EntityCommonStockSharesOutstanding', 'shares'], ['us-gaap', 'StockholdersEquityNoteStockSplitConversionRatio1', 'pure'], ['us-gaap', 'EarningsPerShareDiluted', 'USD/shares']]) { const a = (((facts.facts[ns] || {})[k] || {}).units || {})[u]; if (a) o.f[k] = a.filter(x => x.filed > '2025-01-01').map(x => [x.start || '', x.end, x.val, x.filed, x.form]); } }
  o.docs = [];
  for (const [d, r] of js) { const lo = new Date(Date.parse(d) - 80 * 864e5).toISOString().slice(0, 10), hi = new Date(Date.parse(d) + 4 * 864e5).toISOString().slice(0, 10);
    for (let i = 0; i < F.form.length; i++) if (F.filingDate[i] >= lo && F.filingDate[i] <= hi && /^(8-K|6-K|DEF 14A|DEFA14A|10-Q|10-K)/.test(F.form[i])) {
      const acc = F.accessionNumber[i].replace(/-/g, ''), base = `https://www.sec.gov/Archives/edgar/data/${cik[t]}/${acc}/`; let names = [F.primaryDocument[i]];
      if (/^[86]-K/.test(F.form[i])) { const ix = await get(base + 'index.json'); if (typeof ix !== 'number') names = ix.directory.item.map(x => x.name).filter(n => /\.html?$/i.test(n) && !/index|^R\d+\.htm/i.test(n)); }
      const hit = []; for (const n of names.slice(0, 6)) { const h = await get(base + n, 1); if (typeof h === 'number') { hit.push([n, h]); continue; } const x = h.replace(/<[^>]+>/g, ' ').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' '); for (const m of x.matchAll(/(stock|share|forward|reverse)[- ]split|split of (the|our|its)|stock dividend/gi)) { if (hit.length > 5) break; hit.push([n, x.slice(Math.max(0, m.index - 140), m.index + 140)]); } }
      o.docs.push([d, F.form[i], F.filingDate[i], F.items[i], acc, hit]);
    } }
}
fs.writeFileSync('data/top/split-probe.json', JSON.stringify(out));
