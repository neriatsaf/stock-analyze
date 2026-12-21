// בדיקה לאחור: מריצים גרסה פשוטה של כללי המנתח על נתונים שהיו ידועים בכל סוף שנה, ובודקים מה קרה למניות אחר כך.
// רץ ב־GitHub Actions. קורא את data/edgar ואת מחירי Tiingo מהמטמון הפרטי של הריצה (לא נשמרים במאגר), וכותב רק סיכומים ל־data/backtest.
import fs from 'node:fs';
import path from 'node:path';
import { splitAdjust } from './splits.mjs';

const OUT = process.env.BT_OUT || 'data/backtest';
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

// מחירים חודשיים: סגירה מותאמת בסוף כל חודש, מהמטמון ש־prices.mjs מילא
const PXDIR = process.env.BT_PRICES || '.cache/prices';
async function monthly(t) {
  const f = path.join(PXDIR, t.replace(/[^A-Z0-9.]/g, '') + '.json');
  if (!fs.existsSync(f)) return null;
  const m = JSON.parse(fs.readFileSync(f, 'utf8'));
  return Object.keys(m).length ? m : null;
}
const px = (m, ym) => { if (!m) return null; if (m[ym]) return m[ym]; const [y, mo] = ym.split('-').map(Number); for (let k = 1; k <= 2; k++) { const d = new Date(Date.UTC(y, mo - 1 - k, 1)); const kk = d.toISOString().slice(0, 7); if (m[kk]) return m[kk]; } return null; };
const ret = (m, y, n) => { const a = px(m, `${y}-12`), b = px(m, `${y + n}-12`) ?? (y + n === 2026 ? px(m, '2026-11') : null); return pos(a) && pos(b) ? b / a - 1 : null; };

// המצב בסוף שנה Y: רק דוחות שכבר הוגשו עד אז. בנתונים כפי שהוגשו לראשונה (data/edgar-pit) לפי תאריך ההגשה,
// ובנתונים הרגילים לפי סוף השנה ועוד 90 יום. fm: מדידות מהדוחות לפי שנה (data/filings)
function evalAt(c, Y, prices, erp, fm) {
  const D = `${Y}-12-31`, cut = new Date(Date.UTC(Y, 11, 31) - 90 * 864e5).toISOString().slice(0, 10);
  const ys = c.years.filter(y => y.filed ? y.filed <= D && y.end <= D : y.end <= cut).sort((a, b) => a.end < b.end ? -1 : 1);
  if (ys.length < 4) return null;
  const L = ys[ys.length - 1];
  if (!has(L.ni)) return null;
  // שווי שוק בסוף השנה: שווי הציבור האחרון כפול שינוי המחיר מאז
  const fl = (c.float || []).filter(f => f.d <= D).pop();
  const pF = fl && px(prices, fl.d.slice(0, 7)), pD = px(prices, `${Y}-12`);
  if (!fl || !pos(pF) || !pos(pD)) return null;
  const mcap = fl.v * pD / pF;
  if (!(mcap > 300)) return null;
  // חוב חסר כשאין אף מושג חוב בדוח. חברה בלי מושג חוב שמשלמת ריבית כנראה מדווחת את החוב במושג אחר
  const hasDebt = y => has(y.ltd) || has(y.ltdNc) || has(y.ltdCur) || has(y.std), debtUnknown = y => !hasDebt(y) && pos(y.intExp);
  const debtOf = y => (has(y.ltd) ? y.ltd : (y.ltdNc || 0) + (y.ltdCur || 0)) + (y.std || 0);
  const cashOf = y => (y.cash || 0) + (y.sti || 0);
  const r = { t: c.t, Y, mcap, fails: [], notes: [], must: [], fin: !has(L.curA) && !has(L.opInc) };
  // בדיקות, באותם ספים כמו באתר (גרסה 0.8.5): חוב היא בדיקת חובה, כיסוי ריבית הערה בלבד, ובבנקים תשואה על ההון העצמי
  let py = 0; for (let i = ys.length - 1; i >= 0; i--) { if (pos(ys[i].ni)) py++; else break; }
  if (!(L.ni > 0)) r.fails.push('loss');
  else if (py < 3) r.fails.push('pyears');
  const net = debtOf(L) - cashOf(L);
  if (L.ni > 0 && net > 4 * L.ni && !r.fin && !debtUnknown(L)) { r.fails.push('lev'); r.must.push('lev'); }
  // השקעות הוניות שלא דווחו לא נחשבות אפס: בלעדיהן אין תזרים חופשי
  const f5 = ys.slice(-5).filter(y => has(y.ocf) && has(y.ni) && has(y.capex));
  const sn = f5.reduce((s, y) => s + y.ni, 0), sf = f5.reduce((s, y) => s + y.ocf - y.capex, 0);
  if (!r.fin && f5.length >= 3 && sn > 0 && sf / sn < 0.5) r.fails.push('fcf');
  // רווח שמגובה בתזרים מפעילות, שלוש השנים האחרונות
  const o3 = ys.slice(-3).filter(y => has(y.ocf) && has(y.ni)), on = o3.reduce((s, y) => s + y.ni, 0), oo = o3.reduce((s, y) => s + y.ocf, 0);
  if (!r.fin && o3.length >= 2 && on > 0) { r.ocfConv = oo / on; if (r.ocfConv < 0.8) r.fails.push('ocf'); }
  // מספר המניות, אחרי התאמה לפיצולים: גידול של יותר מ־2% בשנה נכשל
  const sa = splitAdjust(ys), A3 = sa[sa.length - 4], AL = sa[sa.length - 1];
  if (A3 && pos(A3.shA) && pos(AL.shA)) { r.dil = Math.pow(AL.shA / A3.shA, 1 / 3) - 1; if (r.dil > 0.02) r.fails.push('shares'); }
  const roic = median(ys.slice(-5).map(y => { if (debtUnknown(y)) return null; const ic = (y.eq || 0) + debtOf(y) - cashOf(y); return has(y.opInc) && ic > 0 ? y.opInc * 0.79 / ic : null; }));
  if (!r.fin && has(roic) && roic < 0.08) r.fails.push('roic');
  if (r.fin) { const roe = median(ys.slice(-5).map(y => pos(y.eq) && has(y.ni) ? y.ni / y.eq : null)); if (has(roe) && roe < 0.08) r.fails.push('roe'); }
  if (!r.fin && pos(L.intExp) && has(L.opInc) && L.opInc / L.intExp < 3) r.notes.push('icov');
  if (!r.fin && pos(L.curL) && has(L.curA) && L.curA / L.curL < 0.9) r.fails.push('liq');
  // שינוי בפרק גורמי הסיכון בדוח השנתי שהוגש בשנה Y
  const fy = fm && fm[Y]; if (fy && has(fy.riskSim)) { r.riskChg = 1 - fy.riskSim; if (r.riskChg > 0.012) r.fails.push('riskchg'); }
  // שווי: רווח בעוד שנתיים לפי הצמיחה בעבר, כפול מכפיל משולב של המדד והחברה בעבר, מהוון בתשואה הנדרשת
  r.roic = roic; r.fcfConv = sn > 0 ? sf / sn : null;
  const n3 = ys.slice(-4); const g = pos(n3[0].ni) && pos(L.ni) ? clamp(Math.pow(L.ni / n3[0].ni, 1 / 3) - 1, -0.1, 0.25) : 0.03;
  const yrs = 2 + (Date.UTC(Y, 11, 31) - Date.parse(L.end)) / 864e5 / 365.25;
  const niT = L.ni * Math.pow(1 + g, yrs);
  const mkt = SP_PE[Y];
  const pts = (c.float || []).filter(f => f.d <= D && SP_PE[Number(f.d.slice(0, 4))]).map(f => { const yr = ys.find(y => y.end >= f.d && (Date.parse(y.end) - Date.parse(f.d)) / 864e5 <= 366); return yr && pos(yr.ni) ? (f.v / yr.ni) / SP_PE[Number(f.d.slice(0, 4))] : null; }).filter(v => has(v) && v > 0.15 && v < 5);
  const rel = pts.length >= 2 ? clamp(median(pts), 0.4, 3) : null;
  const gf = clamp(Math.pow((1 + g) / 1.07, 3), 0.7, 1.4);
  const parts = [[mkt, 40], ...(rel ? [[rel * mkt, 35]] : []), [mkt * gf, 25]];
  const mult = clamp(Math.exp(parts.reduce((s, [m, w]) => s + w * Math.log(m), 0) / parts.reduce((s, [, w]) => s + w, 0)), mkt * 0.5, mkt * 1.8);
  const h = (RF[Y] ?? 2.5) / 100 + erp / 100;
  // הרווח הוא של שנתיים אחרי סוף השנה הנבדקת, ולכן מהוונים שנתיים, ולא מסוף שנת הכספים האחרונה שדווחה
  r.fair = niT > 0 ? niT * mult / Math.pow(1 + h, 2) : 0; r.mult = mult; r.relM = rel ? rel * mkt : null;
  r.valuePass = r.fair >= mcap;
  r.gap = r.fair > 0 ? mcap / r.fair - 1 : null;
  r.group = r.fails.length ? 'fail' : r.valuePass ? 'pass' : 'pricey';
  return r;
}
// נתוני החברה: כפי שהוגשו לראשונה כשיש (בלי תיקונים מאוחרים), ואחרת הנתונים הרגילים
function loadCo(t) {
  const fp = path.join('data/edgar-pit', t + '.json'), fe = path.join('data/edgar', t + '.json');
  if (fs.existsSync(fp)) { const c = JSON.parse(fs.readFileSync(fp, 'utf8')); c.pit = true; return c; }
  return fs.existsSync(fe) ? JSON.parse(fs.readFileSync(fe, 'utf8')) : null;
}
const flOf = t => { const f = path.join('data/filings', t + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).years || {} : null; };
const stat = a => { const v = a.filter(has); return v.length ? { n: v.length, mean: v.reduce((s, x) => s + x, 0) / v.length, median: median(v) } : { n: 0 }; };

async function main() {
  const list = JSON.parse(fs.readFileSync(path.join(PXDIR, '_list.json'), 'utf8')).filter(t => t !== 'SPY');
  const cos = list.map(loadCo).filter(Boolean);
  const spy = await monthly('SPY');
  if (!spy) throw new Error('no benchmark prices in cache');
  const rows = [], noPx = [];
  for (const c of cos) {
    const p = await monthly(c.t);
    if (!p) { noPx.push(c.t); continue; }
    for (const Y of YEARS) for (const erp of ERP) {
      const r = evalAt(c, Y, p, erp, flOf(c.t)); if (!r) continue;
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
  const exOf = (r, k) => has(r['r' + k]) && has(r['b' + k]) ? r['r' + k] - r['b' + k] : null;
  // פער בתוך כל שנה (חציון הקבוצה פחות חציון האחרות באותה שנה), ואז ממוצע על השנים. חלונות של 3 ו־5 שנים חופפים,
  // ולכן מדווחים גם את השנים שאינן חופפות לחלון של 3 שנים (2015, 2018, 2021)
  const within = (isA, isB, k) => { const byY = {}; for (const Y of YEARS) { const s = rr.filter(r => r.Y === Y), a = s.filter(isA).map(r => exOf(r, k)).filter(has), b = s.filter(isB).map(r => exOf(r, k)).filter(has); if (a.length >= 5 && b.length >= 5) byY[Y] = Math.round((median(a) - median(b)) * 1000) / 10; }
    const v = Object.values(byY), m = v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; return { byYear: byY, mean: m == null ? null : Math.round(m * 10) / 10, pos: v.filter(x => x > 0).length, years: v.length, nonOverlap3: [2015, 2018, 2021].map(Y => byY[Y] ?? null) }; };
  out.withinYear = {};
  for (const k of [1, 3, 5]) out.withinYear['y' + k] = { passVsFail: within(r => !r.fails.length, r => r.fails.length > 0, k), passVsAll: within(r => !r.fails.length, () => true, k), mustFailVsRest: within(r => r.must.length > 0, r => !r.must.length, k) };
  for (const ck of ['loss', 'pyears', 'lev', 'fcf', 'ocf', 'shares', 'roic', 'roe', 'liq', 'riskchg']) {
    const f = rr.filter(r => r.fails.includes(ck)), p = rr.filter(r => !r.fails.includes(ck));
    const ex = (s, k) => stat(s.map(r => exOf(r, k)));
    out.byCheck[ck] = { failN: f.length, fail3: ex(f, 3), pass3: ex(p, 3), fail1: ex(f, 1), pass1: ex(p, 1), within3: within(r => r.fails.includes(ck), r => !r.fails.includes(ck), 3), within1: within(r => r.fails.includes(ck), r => !r.fails.includes(ck), 1) };
  }
  { const f = rr.filter(r => r.notes.includes('icov')), p = rr.filter(r => !r.notes.includes('icov')); out.byCheck.icovNote = { failN: f.length, fail3: stat(f.map(r => exOf(r, 3))), pass3: stat(p.map(r => exOf(r, 3))), within3: within(r => r.notes.includes('icov'), r => !r.notes.includes('icov'), 3) }; }
  out.pitShare = Math.round(cos.filter(c => c.pit).length / cos.length * 100);
  for (const Y of YEARS) { const s = rr.filter(r => r.Y === Y); out.byYear[Y] = { n: s.length, pass: s.filter(r => r.group === 'pass').length, passEx3: stat(s.filter(r => r.group === 'pass').map(r => has(r.r3) && has(r.b3) ? r.r3 - r.b3 : null)), allEx3: stat(s.map(r => has(r.r3) && has(r.b3) ? r.r3 - r.b3 : null)) }; }
  out.noPrices = noPx.slice(0, 50); out.noPricesCount = noPx.length;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(out, null, 1));
  // רשימת המניות שעברו בכל שנה, בלי מחירים ובלי תשואות של מניה בודדת
  fs.writeFileSync(path.join(OUT, 'picks.json'), JSON.stringify(rr.filter(r => r.group === 'pass').map(r => ({ t: r.t, Y: r.Y, gap: r.gap && Math.round(r.gap * 100) / 100 }))));
  console.log(`rows ${rows.length}, priced ${out.priced}/${out.universe}, first-filed data ${out.pitShare}%`);
  console.log(JSON.stringify(out.groups[ERP[0]]));
  console.log('withinYear', JSON.stringify(out.withinYear));
  for (const [k, v] of Object.entries(out.byCheck)) console.log('check', k, v.failN, 'within3', JSON.stringify(v.within3));
}
export { evalAt };
if (!process.env.BT_NO_RUN) main().catch(e => { console.error(e); process.exit(1); });
