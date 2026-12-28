// בדיקת מקורות מחירים: רק קודי תשובה, שמות שדות וספירות. בלי מחירים ובלי מפתחות.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const UA = process.env.SEC_UA, KEY = process.env.TIINGO_KEY, out = { ftd: {}, tiingo: {} };
const ours = new Set(fs.readdirSync('data/edgar').filter(f => /^[A-Z.]+\.json$/.test(f)).map(f => f.slice(0, -5)));
for (const m of ['202510', '202511', '202512', '202606', '202608', '202609', '202610', '202611', '202612']) for (const h of ['a', 'b']) {
  const u = `https://www.sec.gov/files/data/fails-deliver-data/cnsfails${m}${h}.zip`;
  const r = await fetch(u, { headers: { 'User-Agent': UA } }).catch(e => ({ status: String(e.message) }));
  const o = out.ftd[m + h] = { status: r.status };
  if (r.status === 200) {
    fs.writeFileSync('/tmp/f.zip', Buffer.from(await r.arrayBuffer()));
    const rows = execFileSync('unzip', ['-p', '/tmp/f.zip'], { maxBuffer: 1 << 28 }).toString('latin1').split('\n').map(l => l.split('|'));
    o.modified = r.headers.get('last-modified');
    const seen = new Set(), days = {};
    for (const x of rows) if (x.length >= 6 && Number(x[5]) > 0) { const t = x[2].replace(/[\/-]/g, '.'); if (ours.has(t)) { seen.add(t); (days[x[0]] = days[x[0]] || new Set()).add(t); } }
    o.ours = seen.size; o.spy = rows.filter(x => x[2] === 'SPY').length; o.days = Object.fromEntries(Object.entries(days).map(([d, s]) => [d, s.size]));
    o.missing = [...ours].filter(t => !seen.has(t)).slice(0, 60);
  }
  await new Promise(r => setTimeout(r, 300));
}
const H = { Authorization: `Token ${KEY}`, 'Content-Type': 'application/json' };
const hdr = r => Object.fromEntries(['access-control-allow-origin', 'access-control-allow-headers', 'access-control-allow-methods', 'content-type'].map(k => [k, r.headers.get(k)]));
const go = async (name, url, opt) => { try { const r = await fetch(url, opt); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} 
  const o = { status: r.status, bytes: t.length, headers: hdr(r) }; if (Array.isArray(j)) { o.count = j.length; o.fields = Object.keys(j[0] || {}); if (j[0] && j[0].ticker) { const s = new Set(j.map(x => String(x.ticker).toUpperCase().replace(/-/g, '.'))); o.ours = [...ours].filter(t => s.has(t)).length; } } else if (r.status !== 200) o.msg = t.replaceAll(KEY, '***').slice(0, 150); out.tiingo[name] = o; } catch (e) { out.tiingo[name] = { err: e.message.replaceAll(KEY, '***') }; } };
await go('iexAll', 'https://api.tiingo.com/iex/', { headers: H });
await go('iexCors', 'https://api.tiingo.com/iex/?tickers=spy', { headers: { ...H, Origin: 'https://neriatsaf.github.io' } });
await go('preflight', 'https://api.tiingo.com/iex/?tickers=spy', { method: 'OPTIONS', headers: { Origin: 'https://neriatsaf.github.io', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' } });
await go('dailyBulk', 'https://api.tiingo.com/tiingo/daily/prices', { headers: H });
fs.writeFileSync('data/inspect/top-probe.json', JSON.stringify(out, null, 1));
