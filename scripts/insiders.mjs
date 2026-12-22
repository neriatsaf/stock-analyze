// קניות ומכירות של בעלי עניין בשוק הפתוח (טופס 4), מקבצי הנתונים הרבעוניים של רשות ניירות הערך.
// שומר לכל חברה ולכל שנה רק מספר עסקאות וסכום, ב־data/filings/insiders.json.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const UA = process.env.SEC_UA;
if (!UA) { console.log('SEC_UA secret is missing.'); process.exit(1); }
const OUT = 'data/filings/insiders.json';
if (fs.existsSync(OUT) && !process.env.IN_FORCE) { console.log('insiders already done'); process.exit(0); }
const LIST = process.env.FL_LIST || '.cache/prices/_list.json';
const ciks = new Map();
for (const t of JSON.parse(fs.readFileSync(LIST, 'utf8'))) { const f = path.join('data/edgar', t + '.json'); if (fs.existsSync(f)) ciks.set(String(Number(JSON.parse(fs.readFileSync(f, 'utf8')).cik)), t); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tmp = fs.mkdtempSync('/tmp/f345-');
const res = {};
const tsv = file => { const lines = fs.readFileSync(file, 'utf8').split('\n'); const h = lines[0].split('\t'); return { h, rows: lines.slice(1).filter(Boolean).map(l => l.split('\t')) }; };
for (let y = 2014; y <= 2024; y++) for (let q = 1; q <= 4; q++) {
  const url = `https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/${y}q${q}_form345.zip`;
  await sleep(300);
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) { console.log('status', r.status, y, q); continue; }
  const zf = path.join(tmp, 'q.zip'); fs.writeFileSync(zf, Buffer.from(await r.arrayBuffer()));
  const dir = path.join(tmp, `${y}q${q}`); fs.mkdirSync(dir);
  execFileSync('unzip', ['-q', '-o', zf, 'SUBMISSION.tsv', 'NONDERIV_TRANS.tsv', '-d', dir]);
  const sub = tsv(path.join(dir, 'SUBMISSION.tsv'));
  const iA = sub.h.indexOf('ACCESSION_NUMBER'), iC = sub.h.indexOf('ISSUERCIK'), iD = sub.h.indexOf('FILING_DATE');
  const acc = new Map(); for (const r of sub.rows) { const t = ciks.get(String(Number(r[iC]))); if (t) acc.set(r[iA], [t, r[iD]]); }
  const tr = tsv(path.join(dir, 'NONDERIV_TRANS.tsv'));
  const jA = tr.h.indexOf('ACCESSION_NUMBER'), jC = tr.h.indexOf('TRANS_CODE'), jS = tr.h.indexOf('TRANS_SHARES'), jP = tr.h.indexOf('TRANS_PRICEPERSHARE');
  for (const r of tr.rows) {
    const a = acc.get(r[jA]); if (!a) continue;
    const code = r[jC]; if (code !== 'P' && code !== 'S') continue;
    const yr = (String(a[1]).match(/(20\d\d)/) || [])[1]; if (!yr) continue;
    const sh = Number(r[jS]) || 0, pr = Number(r[jP]) || 0, v = sh * pr; if (!(sh > 0 && pr > 0 && pr < 1e5 && v < 2e10)) continue; // טעויות הקלדה בטפסים
    const o = ((res[a[0]] ||= {})[yr] ||= { buys: 0, buyUsd: 0, sells: 0, sellUsd: 0 });
    if (code === 'P') { o.buys++; o.buyUsd += v; } else { o.sells++; o.sellUsd += v; }
  }
  fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(zf, { force: true });
  console.log('quarter', y, q, 'ok');
}
for (const t of Object.keys(res)) for (const y of Object.keys(res[t])) { const o = res[t][y]; o.buyUsd = Math.round(o.buyUsd); o.sellUsd = Math.round(o.sellUsd); }
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(res));
console.log('insiders companies', Object.keys(res).length);
