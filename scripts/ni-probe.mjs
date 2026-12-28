// זמני: מוסיף לכל הקבצים את הנתונים הרבעוניים (q), ובודק שהרווח של בעלי המניות שחושב מהמאגר זהה לזה שנשמר. נמחק אחרי ההרצה
import fs from 'node:fs';
process.env.EDGAR_NO_RUN = '1'; const { compact } = await import('./edgar.mjs');
const UA = process.env.SEC_UA, get = async u => { for (let i = 0; i < 3; i++) { const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.ok) return r.json(); if (r.status === 404) return null; await new Promise(z => setTimeout(z, 1500)); } return null; };
const L = fs.readdirSync('data/edgar').filter(f => /^[A-Z.]+\.json$/.test(f)); let n = 0, q = 0, diff = [], newer = [];
async function one(f) { const p = 'data/edgar/' + f, c = JSON.parse(fs.readFileSync(p)), j = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${c.cik}.json`); if (!j) return; const k = compact(c.t, c.cik, j), A = c.years[c.years.length - 1], B = k.years[k.years.length - 1]; n++;
  for (const y of c.years) { const z = k.years.find(x => x.end === y.end); if (z) for (const f of ['niA', 'niF']) if ((z[f] ?? null) !== (y[f] ?? null)) diff.push([c.t, y.end, f, y[f] ?? null, z[f] ?? null]); }
  if (A.end !== B.end) { newer.push([c.t, A.end, B.end]); return; } delete c.q; if (k.q) { c.q = k.q; q++; } fs.writeFileSync(p, JSON.stringify(c)); }
await Promise.all([0, 1, 2, 3].map(async w => { await new Promise(z => setTimeout(z, w * 130)); while (L.length) { const t = Date.now(), f = L.shift(); await one(f).catch(e => console.log('err', f, e.message)); await new Promise(z => setTimeout(z, Math.max(0, 560 - (Date.now() - t)))); } }));
fs.writeFileSync('data/inspect/ni-probe2.json', JSON.stringify({ n, q, diff, newer })); console.log('done', n, q, diff.length, newer.length);
