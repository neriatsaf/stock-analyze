// בדיקה לאחור: מריצים גרסה פשוטה של כללי המנתח על נתונים שהיו ידועים בכל סוף שנה, ובודקים מה קרה למניות אחר כך.
// רץ ב־GitHub Actions. קורא את data/edgar, מושך מחירים חודשיים מ־Stooq בזמן הריצה (לא שומר אותם), וכותב את התוצאות ל־data/backtest.
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'data/backtest';
// מכפיל רווח של מדד S&P 500 בסוף שנה (דמודרן, מדד חלקי רווח 12 החודשים)
const SP_PE = { 2012: 13.92, 2013: 17.2, 2014: 18.22, 2015: 19.22, 2016: 20.57, 2017: 21.4, 2018: 16.9, 2019: 19.9, 2020: 26.88, 2021: 23.09, 2022: 17.49, 2023: 21.55, 2024: 24.17, 2025: 25.21 };
// תשואת אג״ח ארה״ב ל־10 שנים בסוף שנה, בקירוב
const RF = { 2015: 2.27, 2016: 2.45, 2017: 2.4, 2018: 2.69, 2019: 1.92, 2020: 0.93, 2021: 1.52, 2022: 3.88, 2023: 3.88 };
const YEARS = (process.env.BT_YEARS || '2015,2016,2017,2018,2019,2020,2021,2022,2023').split(',').map(Number);
const ERP = (process.env.BT_ERP || '10').split(',').map(Number); // פרמיה לבדיקה (בנקודות אחוז)
const sleep = ms => new Promise(r => setTimeout(r, ms));
const has = x => typeof x === 'number' && isFinite(x), pos = x => has(x) && x > 0;
const median = a => { const s = a.filter(has).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// מחירים חודשיים: סגירה בסוף כל חודש (מותאם לפיצולים)
let last = 0;
async function monthly(sym) {
  const w = last + 600 - Date.now(); if (w > 0) await sleep(w); last = Date.now();
  try {
    const r = await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(sym)}&i=m`, { headers: { 'User-Agent': 'Mozilla/5.0 (stock-analyze backtest)' } });
    const t = await r.text();
    if (!r.ok) { if (!monthly.logged) { monthly.logged = true; console.log('stooq status', r.status, t.slice(0, 300).replace(/\s+/g, ' ')); } return null; }
    if (!/^Date,/i.test(t)) { if (!monthly.logged) { monthly.logged = true; console.log('stooq answer', r.status, t.slice(0, 300).replace(/\s+/g, ' ')); } return null; }
    const m = {};
    for (const line of t.trim().split('\n').slice(1)) { const [d, , , , c] = line.split(','); const v = Number(c); if (d && v > 0) m[d.slice(0, 7)] = v; }
    return Object.keys(m).length ? m : null;
  } catch (e) { if (!monthly.loggedE) { monthly.loggedE = true; console.log('stooq error', e && e.message, e && e.cause && e.cause.code); } return null; }
}
const px = (m, ym) => { if (!m) return null; if (m[ym]) return m[ym]; const [y, mo] = ym.split('-').map(Number); for (let k = 1; k <= 2; k++) { const d = new Date(Date.UTC(y, mo - 1 - k, 1)); const kk = d.toISOString().slice(0, 7); if (m[kk]) return m[kk]; } return null; };
const ret = (m, y, n) => { const a = px(m, `${y}-12`), b = px(m, `${y + n}-12`) ?? (y + n === 2026 ? px(m, '2026-11') : null); return pos(a) && pos(b) ? b / a - 1 : null; };

// המצב בסוף שנה Y: רק דוחות שנה שהסתיימו 90 יום לפני כן
function evalAt(c, Y, prices, erp) {
  const D = `${Y}-12-31`, cut = new Date(Date.UTC(Y, 11, 31) - 90 * 864e5).toISOString().slice(0, 10);
  const ys = c.years.filter(y => y.end <= cut).sort((a, b) => a.end < b.end ? -1 : 1);
  if (ys.length < 4) return null;
  const L = ys[ys.length - 1];
  if (!has(L.ni)) return null;
  // שווי שוק בסוף השנה: שווי הציבור האחרון כפול שינוי המחיר מאז
  const fl = (c.float || []).filter(f => f.d <= D).pop();
  const pF = fl && px(prices, fl.d.slice(0, 7)), pD = px(prices, `${Y}-12`);
  if (!fl || !pos(pF) || !pos(pD)) return null;
  const mcap = fl.v * pD / pF;
  if (!(mcap > 300)) return null;
  const debtOf = y => (has(y.ltd) ? y.ltd : (y.ltdNc || 0) + (y.ltdCur || 0)) + (y.std || 0);
  const cashOf = y => (y.cash || 0) + (y.sti || 0);
  const r = { t: c.t, Y, mcap, fails: [], fin: !has(L.curA) && !has(L.opInc) };
  // בדיקות
  let py = 0; for (let i = ys.length - 1; i >= 0; i--) { if (pos(ys[i].ni)) py++; else break; }
  if (!(L.ni > 0)) r.fails.push('loss');
  else if (py < 3) r.fails.push('pyears');
  const net = debtOf(L) - cashOf(L);
  if (L.ni > 0 && net > 4 * L.ni && !r.fin) r.fails.push('lev');
  const f5 = ys.slice(-5).filter(y => has(y.ocf) && has(y.ni));
  const sn = f5.reduce((s, y) => s + y.ni, 0), sf = f5.reduce((s, y) => s + y.ocf - (y.capex || 0), 0);
  if (!r.fin && f5.length >= 3 && sn > 0 && sf / sn < 0.5) r.fails.push('fcf');
  const roic = median(ys.slice(-5).map(y => { const ic = (y.eq || 0) + debtOf(y) - cashOf(y); return has(y.opInc) && ic > 0 ? y.opInc * 0.79 / ic : null; }));
  if (!r.fin && has(roic) && roic < 0.08) r.fails.push('roic');
  if (!r.fin && pos(L.intExp) && has(L.opInc) && L.opInc / L.intExp < 3) r.fails.push('icov');
  if (!r.fin && pos(L.curL) && has(L.curA) && L.curA / L.curL < 0.9) r.fails.push('liq');
  // שווי: רווח בעוד שנתיים לפי הצמיחה בעבר, כפול מכפיל משולב של המדד והחברה בעבר, מהוון בתשואה הנדרשת
  r.roic = roic; r.fcfConv = sn > 0 ? sf / sn : null;
  const n3 = ys.slice(-4); const g = pos(n3[0].ni) && pos(L.ni) ? clamp(Math.pow(L.ni / n3[0].ni, 1 / 3) - 1, -0.1, 0.25) : 0.03;
  const yrs = 2 + (Date.UTC(Y, 11, 31) - Date.parse(L.end)) / 864e5 / 365.25;
  const niT = L.ni * Math.pow(1 + g, yrs);
  const mkt = SP_PE[Y];
  const pts = (c.float || []).filter(f => f.d <= D && SP_PE[Number(f.d.slice(0, 4))]).map(f => { const yr = ys.find(y => y.end >= f.d); return yr && pos(yr.ni) ? (f.v / yr.ni) / SP_PE[Number(f.d.slice(0, 4))] : null; }).filter(v => has(v) && v > 0.15 && v < 5);
  const rel = pts.length >= 2 ? clamp(median(pts), 0.4, 3) : null;
  const gf = clamp(Math.pow((1 + g) / 1.07, 3), 0.7, 1.4);
  const parts = [[mkt, 40], ...(rel ? [[rel * mkt, 35]] : []), [mkt * gf, 25]];
  const mult = clamp(Math.exp(parts.reduce((s, [m, w]) => s + w * Math.log(m), 0) / parts.reduce((s, [, w]) => s + w, 0)), mkt * 0.5, mkt * 1.8);
  const h = (RF[Y] ?? 2.5) / 100 + erp / 100;
  r.fair = niT > 0 ? niT * mult / Math.pow(1 + h, yrs) : 0;
  r.valuePass = r.fair >= mcap;
  r.gap = r.fair > 0 ? mcap / r.fair - 1 : null;
  r.group = r.fails.length ? 'fail' : r.valuePass ? 'pass' : 'pricey';
  return r;
}
const stat = a => { const v = a.filter(has); return v.length ? { n: v.length, mean: v.reduce((s, x) => s + x, 0) / v.length, median: median(v) } : { n: 0 }; };

async function main() {
  const files = fs.readdirSync('data/edgar').filter(f => /^[A-Z.]+\.json$/.test(f) && f !== 'index.json');
  const max = Number(process.env.BT_MAX || 600);
  const cos = files.slice(0, max).map(f => JSON.parse(fs.readFileSync(path.join('data/edgar', f), 'utf8')));
  const spy = await monthly('spy.us');
  if (!spy) throw new Error('no benchmark prices from stooq');
  const rows = [], noPx = [];
  for (const c of cos) {
    const sym = c.t.toLowerCase().replace(/\./g, '-') + '.us';
    const p = await monthly(sym);
    if (!p) { noPx.push(c.t); continue; }
    for (const Y of YEARS) for (const erp of ERP) {
      const r = evalAt(c, Y, p, erp); if (!r) continue;
      r.erp = erp; r.r1 = ret(p, Y, 1); r.r3 = ret(p, Y, 3); r.r5 = ret(p, Y, 5);
      r.b1 = ret(spy, Y, 1); r.b3 = ret(spy, Y, 3); r.b5 = ret(spy, Y, 5);
      rows.push(r);
    }
  }
  const out = { upd: new Date().toISOString(), universe: cos.length, priced: cos.length - noPx.length, years: YEARS, erp: ERP, groups: {}, byCheck: {}, byYear: {}, gapBins: {} };
  for (const erp of ERP) {
    const rr = rows.filter(r => r.erp === erp);
    const G = {}; for (const g of ['pass', 'pricey', 'fail', 'all']) {
      const s = g === 'all' ? rr : rr.filter(r => r.group === g);
      G[g] = {};
      for (const k of [1, 3, 5]) { const ex = s.map(r => has(r['r' + k]) && has(r['b' + k]) ? r['r' + k] - r['b' + k] : null); G[g]['y' + k] = { ret: stat(s.map(r => r['r' + k])), excess: stat(ex), beat: (() => { const v = ex.filter(has); return v.length ? v.filter(x => x > 0).length / v.length : null; })() }; }
    }
    out.groups[erp] = G;
    // לפי פער המחיר מהשווי
    const bins = [[-9, -0.3], [-0.3, 0], [0, 0.5], [0.5, 1.5], [1.5, 99]];
    out.gapBins[erp] = bins.map(([a, b]) => { const s = rr.filter(r => !r.fails.length && has(r.gap) && r.gap >= a && r.gap < b); return { from: a, to: b, y3: stat(s.map(r => has(r.r3) && has(r.b3) ? r.r3 - r.b3 : null)), y1: stat(s.map(r => has(r.r1) && has(r.b1) ? r.r1 - r.b1 : null)) }; });
  }
  const rr = rows.filter(r => r.erp === ERP[0]);
  for (const ck of ['loss', 'pyears', 'lev', 'fcf', 'roic', 'icov', 'liq']) {
    const f = rr.filter(r => r.fails.includes(ck)), p = rr.filter(r => !r.fails.includes(ck));
    const ex = (s, k) => stat(s.map(r => has(r['r' + k]) && has(r['b' + k]) ? r['r' + k] - r['b' + k] : null));
    out.byCheck[ck] = { failN: f.length, fail3: ex(f, 3), pass3: ex(p, 3), fail1: ex(f, 1), pass1: ex(p, 1) };
  }
  for (const Y of YEARS) { const s = rr.filter(r => r.Y === Y); out.byYear[Y] = { n: s.length, pass: s.filter(r => r.group === 'pass').length, passEx3: stat(s.filter(r => r.group === 'pass').map(r => has(r.r3) && has(r.b3) ? r.r3 - r.b3 : null)), allEx3: stat(s.map(r => has(r.r3) && has(r.b3) ? r.r3 - r.b3 : null)) }; }
  out.noPrices = noPx.slice(0, 50); out.noPricesCount = noPx.length;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(out, null, 1));
  // רשימת המניות שעברו בכל שנה, בלי מחירים
  fs.writeFileSync(path.join(OUT, 'picks.json'), JSON.stringify(rr.filter(r => r.group === 'pass').map(r => ({ t: r.t, Y: r.Y, gap: r.gap && Math.round(r.gap * 100) / 100, r1: r.r1 && Math.round(r.r1 * 1000) / 1000, r3: r.r3 && Math.round(r.r3 * 1000) / 1000, r5: r.r5 && Math.round(r.r5 * 1000) / 1000 }))));
  console.log(`rows ${rows.length}, priced ${out.priced}/${out.universe}`);
  console.log(JSON.stringify(out.groups[ERP[0]]));
}
export { evalAt };
if (!process.env.BT_NO_RUN) main().catch(e => { console.error(e); process.exit(1); });
