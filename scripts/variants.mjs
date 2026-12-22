// משווה כמה דרכים לחשב שווי הוגן בבדיקה לאחור. לכל דרך: ציון "זול" לכל חברה בסוף כל שנה,
// חלוקה לחמישונים בכל שנה, ותשואה עודפת על SPY של החמישון הזול מול היקר. שומר רק סיכומים.
process.env.BT_NO_RUN = '1';
import fs from 'node:fs';
import path from 'node:path';
const { evalAt, rowsAt, debtOf, debtUnknown, riskSimAt, floatAt, endYM } = await import('./backtest.mjs');
const { splitAdjust } = await import('./splits.mjs');

const PXDIR = process.env.BT_PRICES || '.cache/prices';
const OUT = process.env.BT_OUT || 'data/backtest/variants';
const YEARS = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024];
const SP_PE = { 2012: 13.92, 2013: 17.2, 2014: 18.22, 2015: 19.22, 2016: 20.57, 2017: 21.4, 2018: 16.9, 2019: 19.9, 2020: 26.88, 2021: 23.09, 2022: 17.49, 2023: 21.55, 2024: 24.17, 2025: 25.21 };
const RF = { 2015: 2.27, 2016: 2.45, 2017: 2.4, 2018: 2.69, 2019: 1.92, 2020: 0.93, 2021: 1.52, 2022: 3.88, 2023: 3.88, 2024: 4.58 };
const has = x => typeof x === 'number' && isFinite(x), pos = x => has(x) && x > 0;
const median = a => { const s = a.filter(has).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const load = t => { const f = path.join(PXDIR, t.replace(/[^A-Z0-9.]/g, '') + '.json'); if (!fs.existsSync(f)) return null; const m = JSON.parse(fs.readFileSync(f, 'utf8')); return Object.keys(m).length ? m : null; };
// מחיר של חודש מסוים בלבד. החודש האחרון המלא הוא נובמבר 2026
const px = (m, ym) => m && pos(m[ym]) ? m[ym] : null;
const ret = (m, y, n) => { const e = endYM(y, n); if (!e) return null; const a = px(m, `${y}-12`), b = px(m, e); return pos(a) && pos(b) ? b / a - 1 : null; };

// נתונים נוספים: גבוה יותר = טוב יותר לפי הסברה המקובלת
function extra(ys, L, Y, p, net) {
  const o = {};
  // מגמת מחיר: תשואה ב־12 החודשים שהסתיימו חודש לפני סוף השנה
  const a = px(p, `${Y - 1}-11`), b = px(p, `${Y}-11`);
  o.momentum = pos(a) && pos(b) ? b / a - 1 : null;
  // תנודתיות נמוכה: סטיית תקן של תשואות חודשיות ב־36 החודשים האחרונים (שלילי = תנודתי)
  const rs = []; for (let k = 35; k >= 1; k--) { const d1 = new Date(Date.UTC(Y, 11 - k, 1)).toISOString().slice(0, 7), d2 = new Date(Date.UTC(Y, 12 - k, 1)).toISOString().slice(0, 7); if (pos(p[d1]) && pos(p[d2])) rs.push(p[d2] / p[d1] - 1); }
  if (rs.length >= 24) { const m = rs.reduce((x, y) => x + y, 0) / rs.length; o.lowVol = -Math.sqrt(rs.reduce((x, y) => x + (y - m) ** 2, 0) / rs.length); }
  // רכישה עצמית: שינוי במספר המניות בשלוש שנים (פחות מניות = טוב), אחרי התאמה לפיצולים. שנים שאי אפשר להתאים לא נכנסות
  const y3 = ys[ys.length - 4];
  const sa = splitAdjust(ys), A3 = sa[sa.length - 4], AL = sa[sa.length - 1];
  if (A3 && pos(A3.shA) && pos(AL.shA)) { const ch = AL.shA / A3.shA - 1; if (Math.abs(ch) < 0.6) o.buyback = -ch; }
  // איכות רווח: רווח שלא נתמך בתזרים מפעילות, מול ההון המושקע (פחות = טוב)
  const ic = has(net) ? (L.eq || 0) + Math.max(0, net + (L.cash || 0) + (L.sti || 0)) : null;
  if (has(L.ni) && has(L.ocf) && pos(ic)) o.accruals = -(L.ni - L.ocf) / ic;
  // צמיחה בהכנסות בשלוש שנים
  if (y3 && pos(y3.rev) && pos(L.rev)) o.revGrowth = Math.pow(L.rev / y3.rev, 1 / 3) - 1;
  // שיפור בשולי הרווח התפעולי מול שלוש שנים קודם
  if (y3 && pos(y3.rev) && pos(L.rev) && has(y3.opInc) && has(L.opInc)) o.marginUp = L.opInc / L.rev - y3.opInc / y3.rev;
  // יציבות שולי הרווח בחמש שנים (פחות תנודה = טוב)
  const mg = ys.slice(-5).filter(y => pos(y.rev) && has(y.opInc)).map(y => y.opInc / y.rev);
  if (mg.length >= 4) { const m = mg.reduce((x, y) => x + y, 0) / mg.length; o.stable = -Math.sqrt(mg.reduce((x, y) => x + (y - m) ** 2, 0) / mg.length); }
  // רווחיות תפעולית על ההון המושקע
  if (has(L.opInc) && pos(ic)) o.opProf = L.opInc / ic;
  // רווח גולמי ביחס לנכסים (Novy-Marx): רווח גולמי, או הכנסות פחות עלות המכר, חלקי סך הנכסים בסוף השנה הקודמת
  { const P = ys[ys.length - 2], gp = has(L.gp) ? L.gp : has(L.rev) && has(L.cogs) ? L.rev - L.cogs : null, as = P && pos(P.assets) ? P.assets : pos(L.assets) ? L.assets : null; if (has(gp) && pos(as)) o.grossProf = gp / as; }
  // תגמול במניות מול ההכנסות (פחות = טוב)
  if (has(L.sbc) && pos(L.rev)) o.lowSbc = -L.sbc / L.rev;
  return o;
}
// ציונים: גבוה יותר = זול יותר. כולם לפי דוחות שהסתיימו 90 יום לפני סוף השנה.
function scores(c, Y, r, p) {
  const cut = new Date(Date.UTC(Y, 11, 31) - 90 * 864e5).toISOString().slice(0, 10);
  const ys = rowsAt(c, Y);
  const L = ys[ys.length - 1], mcap = r.mcap, mkt = SP_PE[Y], h = (RF[Y] ?? 2.5) / 100 + 0.1;
  // השקעות הוניות שלא דווחו לא נחשבות אפס
  const fcf = y => has(y.ocf) && has(y.capex) ? y.ocf - y.capex - (y.sbc || 0) : null;
  const f3 = ys.slice(-3).map(fcf).filter(has), fAvg = f3.length >= 2 ? f3.reduce((s, x) => s + x, 0) / f3.length : null;
  const n3 = ys.slice(-4); const g = pos(n3[0].ni) && pos(L.ni) ? clamp(Math.pow(L.ni / n3[0].ni, 1 / 3) - 1, -0.1, 0.25) : 0.03;
  const yrs = 2 + (Date.UTC(Y, 11, 31) - Date.parse(L.end)) / 864e5 / 365.25;
  const D = `${Y}-12-31`;
  const pts = floatAt(c, D, cut).filter(f => SP_PE[Number(f.d.slice(0, 4))]).map(f => { const yr = ys.find(y => y.end >= f.d && (Date.parse(y.end) - Date.parse(f.d)) / 864e5 <= 366); return yr && pos(yr.ni) ? (f.v / yr.ni) / SP_PE[Number(f.d.slice(0, 4))] : null; }).filter(v => has(v) && v > 0.15 && v < 5);
  const rel = pts.length >= 2 ? median(pts) : null;
  const relNow = pos(L.ni) ? (mcap / L.ni) / mkt : null;
  // תזרים מהוון: תזרים ממוצע, צמיחה לפי העבר (עד 15%) דועכת ל־2.5% בשנה העשירית
  let dcf = null;
  if (pos(fAvg)) { let v = 0, f = fAvg, gg = clamp(g, 0, 0.15); for (let i = 1; i <= 10; i++) { const gi = gg + (0.025 - gg) * (i - 1) / 9; f *= 1 + gi; v += f / Math.pow(1 + h, i); } v += f * 1.025 / (h - 0.025) / Math.pow(1 + h, 10); dcf = v; }
  // חוב לא ידוע: שיטות שתלויות בחוב לא מחושבות
  const unk = debtUnknown(L), net = unk ? null : debtOf(L) - (L.cash || 0) - (L.sti || 0);
  // שווי לפי תזרים כמו באתר: תזרים חופשי אחרון אחרי תגמול במניות, צמיחה לפי העבר בשנתיים הראשונות (במקום תחזית),
  // דועכת עד הצמיחה ארוכת הטווח בשנה העשירית, היוון בריבית ועוד 5, ומוסיפים רק מזומן. בודקים 2.5%, 3% ו־4%
  const dcfT = gT => { const f0 = fcf(L), rr = (RF[Y] ?? 2.5) / 100 + 0.05; if (!pos(f0) || rr <= gT + 0.01) return null;
    let pv = 0, v = f0, gg = clamp(g, -0.1, 0.4);
    for (let t = 1; t <= 10; t++) { const gi = t <= 2 ? gg : gg + (gT - gg) * Math.min(1, t / 10); v *= 1 + gi; pv += v / Math.pow(1 + rr, t); }
    return (pv + v * (1 + gT) / (rr - gT) / Math.pow(1 + rr, 10) + (L.cash || 0) + (L.sti || 0)) / mcap; };
  return {
    dcfT25: dcfT(0.025), dcfT3: dcfT(0.03), dcfT4: dcfT(0.04),
    blend: has(r.gap) ? -r.gap : null,                                   // השיטה של המנתח היום
    market: pos(L.ni) ? L.ni * Math.pow(1 + g, yrs) * mkt / Math.pow(1 + h, 2) / mcap : null, // מכפיל המדד בלבד (רווח בעוד שנתיים, מהוון שנתיים)
    ownHist: pos(rel) && pos(relNow) ? rel / relNow : null,                 // המכפיל מול הממוצע של החברה עצמה
    earnYield: pos(L.ni) ? L.ni / mcap : null,                              // תשואת רווח
    fcfYield: has(fAvg) ? fAvg / mcap : null,                               // תשואת תזרים חופשי (אחרי תגמול במניות)
    evFcf: has(fAvg) && has(net) && mcap + net > 0 ? fAvg / (mcap + net) : null,         // תזרים מול שווי החברה כולל חוב
    expRet: pos(L.ni) ? L.ni / mcap + g : null,                             // תשואה צפויה: תשואת רווח ועוד צמיחה
    dcf: pos(dcf) && has(net) ? (dcf - net) / mcap : null,                              // תזרים מהוון
    qualVal: has(fAvg) && has(r.roic) ? null : null,                        // מחושב אחר כך לפי דירוגים
    _fy: has(fAvg) ? fAvg / mcap : null, _roic: r.roic,
    ...extra(ys, L, Y, p, net),
  };
}
// מתאם דירוג עם דירוג ממוצע לערכים זהים (בלי שהסדר ברשימה, שהוא הגודל של היום, ישבור שוויון)
const avgRank = v => { const idx = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]); const r = Array(v.length); for (let k = 0; k < idx.length;) { let e = k; while (e + 1 < idx.length && idx[e + 1][0] === idx[k][0]) e++; for (let m = k; m <= e; m++) r[idx[m][1]] = (k + e) / 2; k = e + 1; } return r; };
const spearman = (a, b) => { const n = a.length; if (n < 10) return null; const ra = avgRank(a), rb = avgRank(b), ma = ra.reduce((x, y) => x + y, 0) / n, mb = rb.reduce((x, y) => x + y, 0) / n; let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { sab += (ra[i] - ma) * (rb[i] - mb); saa += (ra[i] - ma) ** 2; sbb += (rb[i] - mb) ** 2; } return saa && sbb ? sab / Math.sqrt(saa * sbb) : null; };
// ערבוב קבוע לפני מיון, כדי ששוויון בציון לא ייקבע לפי סדר הרשימה (הגדולות היום קודם)
// מחולל מספרים אקראיים עם זרע קבוע (mulberry32). הקודם איבד דיוק ונכנס למעגל אחרי כ־16 אלף הגרלות
const rnd = (a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(12345);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const list = JSON.parse(fs.readFileSync(path.join(PXDIR, '_list.json'), 'utf8')).filter(t => t !== 'SPY');
// מדידות מהדוחות (אם נאספו): לכל שנה, לפי מה שהוגש באותה שנה
const FL = {}; for (const t of list) { const f = path.join('data/filings', t + '.json'); if (fs.existsSync(f)) FL[t] = JSON.parse(fs.readFileSync(f, 'utf8')).years || {}; }
const INS = fs.existsSync('data/filings/insiders.json') ? JSON.parse(fs.readFileSync('data/filings/insiders.json', 'utf8')) : {};
function fileFactors(t, Y, mcap) {
  const o = {}, f = FL[t], fy = f && f[Y], fp = f && f[Y - 1];
  if (fy && has(fy.cust)) { o.noBigCustomer = -fy.cust; o.flagCustomer = fy.cust > 0 ? 1 : 0; }
  // השוואה רק כשהדוח של השנה הקודמת נקרא
  const rs = riskSimAt(f, Y); if (has(rs)) o.riskSame = rs;
  if (fy && fp && pos(fy.riskLen) && pos(fp.riskLen)) o.riskShort = -(fy.riskLen / fp.riskLen - 1);
  if (fy && has(fy.weak)) o.flagWeakControl = fy.weak;
  if (fy && has(fy.gc)) o.flagGoingConcern = fy.gc;
  if (f) { o.fewExecChanges = -((fy && fy.exec) || 0); o.flagExecChange = (fy && fy.exec) ? 1 : 0; }
  const iy = INS[t] && INS[t][Y];
  // סכומים של יותר מכל שווי החברה הם טעות הקלדה בטפסים, ולא נכנסים
  if (iy && (iy.buyUsd > mcap * 1e6 || iy.sellUsd > mcap * 1e6)) return o;
  if (Object.keys(INS).length) { o.flagInsiderBuy = iy && iy.buys > 0 ? 1 : 0; o.insiderNet = iy ? (iy.buyUsd - iy.sellUsd) / (mcap * 1e6) : 0; }
  return o;
}
const spy = load('SPY'); if (!spy) throw new Error('no SPY prices');
const rows = [];
for (const t of list) {
  const fp = path.join('data/edgar-pit', t + '.json'), f = fs.existsSync(fp) ? fp : path.join('data/edgar', t + '.json'); if (!fs.existsSync(f)) continue;
  const c = JSON.parse(fs.readFileSync(f, 'utf8')), p = load(t); if (!p) continue;
  for (const Y of YEARS) {
    const r = evalAt(c, Y, p, 5, FL[t]); if (!r) continue;
    const s = { ...scores(c, Y, r, p), ...fileFactors(t, Y, r.mcap) };
    // תוספת לחברות איכות: תשואה על ההון 20% ומעלה, תזרים חופשי 80% מהרווח ומעלה, ומספר מניות שלא גדל. המכפיל שלהן לא יורד מתחת למכפיל ההיסטורי שלהן
    const r5 = evalAt(c, Y, p, 5, FL[t]);
    const qual = has(r.roic) && r.roic >= 0.2 && has(r.fcfConv) && r.fcfConv >= 0.8 && has(s.buyback) && s.buyback >= 0;
    let gapQ = r5 && has(r5.gap) ? r5.gap : null;
    if (qual && r5 && pos(r5.fair) && pos(r5.relM) && r5.relM > r5.mult) gapQ = r5.mcap / (r5.fair * r5.relM / r5.mult) - 1;
    s.blendQual = has(gapQ) ? -gapQ : null; s.blend5 = r5 && has(r5.gap) ? -r5.gap : null;
    s._qual = qual ? 1 : 0; s._exp5 = r5 && has(r5.gap) ? (r5.gap > 0 ? 1 : 0) : null; s._expQ = has(gapQ) ? (gapQ > 0 ? 1 : 0) : null;
    const ex = n => { const a = ret(p, Y, n), b = ret(spy, Y, n); return has(a) && has(b) ? a - b : null; };
    rows.push({ Y, ok: !r.fails.length, fails: r.fails, tested: r.tested, sic: r.sic, mcap: r.mcap, fair5: r5 && pos(r5.fair) ? r5.fair : null, riskChg: r.riskChg, s, e1: ex(1), e3: ex(3), e5: ex(5), gap5: r5 && has(r5.gap) ? r5.gap : null });
  }
}
// איכות וזול: ממוצע הדירוג של תשואת התזרים ושל התשואה על ההון, בתוך כל שנה
for (const Y of YEARS) {
  const ys = rows.filter(r => r.Y === Y && has(r.s._fy) && has(r.s._roic));
  const rank = k => { const s = shuffle([...ys]).sort((a, b) => a.s[k] - b.s[k]); s.forEach((r, i) => { r['_r' + k] = i / s.length; }); };
  rank('_fy'); rank('_roic'); ys.forEach(r => { r.s.qualVal = (r._r_fy + r._r_roic) / 2; });
}
const VARS = ['blend', 'blend5', 'blendQual', 'market', 'ownHist', 'earnYield', 'fcfYield', 'evFcf', 'expRet', 'dcf', 'dcfT25', 'dcfT3', 'dcfT4', 'qualVal', 'momentum', 'lowVol', 'buyback', 'accruals', 'revGrowth', 'marginUp', 'stable', 'opProf', 'grossProf', 'lowSbc', 'noBigCustomer', 'riskSame', 'riskShort', 'fewExecChanges', 'insiderNet'];
const FLAGS = ['flagCustomer', 'flagWeakControl', 'flagGoingConcern', 'flagExecChange', 'flagInsiderBuy'];
const out = { upd: new Date().toISOString(), rows: rows.length, note: 'excess return over SPY; Q1 = cheapest fifth each year', sets: {} };
for (const set of ['all', 'passedChecks']) {
  out.sets[set] = {};
  for (const v of VARS) {
    const R = { q: {}, ic: {}, years: {} };
    for (const k of ['e1', 'e3', 'e5']) {
      const qs = [[], [], [], [], []], ics = [];
      for (const Y of YEARS) {
        const s = shuffle(rows.filter(r => r.Y === Y && (set === 'all' || r.ok) && has(r.s[v]) && has(r[k]))).sort((a, b) => b.s[v] - a.s[v]);
        if (s.length < 25) continue;
        s.forEach((r, i) => qs[Math.min(4, Math.floor(i * 5 / s.length))].push(r[k]));
        const ic = spearman(s.map(r => r.s[v]), s.map(r => r[k])); if (has(ic)) ics.push(ic);
        if (k === 'e3') { const n = s.length, top = s.slice(0, Math.floor(n / 5)).map(r => r[k]), bot = s.slice(n - Math.floor(n / 5)).map(r => r[k]); R.years[Y] = Math.round((median(top) - median(bot)) * 1000) / 10; }
      }
      R.q[k] = qs.map(a => ({ n: a.length, med: a.length ? Math.round(median(a) * 1000) / 10 : null }));
      R.ic[k] = ics.length ? Math.round(ics.reduce((x, y) => x + y, 0) / ics.length * 1000) / 1000 : null;
    }
    out.sets[set][v] = R;
  }
}
// שינויים במנהלים לפי ערך ולא לפי חמישונים (משתנה בדיד עם הרבה ערכים זהים): 0, 1 עד 3, 4, 5 ומעלה. חציון בתוך כל שנה מול חציון השנה
out.execGroups = {};
{ const gs = { '0': x => x === 0, '1-3': x => x >= 1 && x <= 3, '4': x => x === 4, '5+': x => x >= 5 };
  for (const [g, f] of Object.entries(gs)) { const byY = {}; let n = 0; for (const Y of YEARS) { const all = rows.filter(r => r.Y === Y && has(r.s.fewExecChanges) && has(r.e3)); const a = all.filter(r => f(-r.s.fewExecChanges)).map(r => r.e3); n += a.length; if (a.length >= 5) byY[Y] = Math.round((median(a) - median(all.map(r => r.e3))) * 1000) / 10; }
    const v = Object.values(byY); out.execGroups[g] = { n, vsYearMedian3: byY, mean: v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length * 10) / 10 : null, pos: v.filter(x => x > 0).length, years: v.length }; } }
// סימנים של כן או לא: חברות עם הסימן מול חברות בלעדיו
out.flags = {};
for (const fg of FLAGS) {
  const R = {};
  for (const k of ['e1', 'e3']) {
    const on = rows.filter(r => r.s[fg] === 1 && has(r[k])).map(r => r[k]), off = rows.filter(r => r.s[fg] === 0 && has(r[k])).map(r => r[k]);
    R[k] = { nOn: on.length, nOff: off.length, on: on.length ? Math.round(median(on) * 1000) / 10 : null, off: off.length ? Math.round(median(off) * 1000) / 10 : null };
  }
  R.years = {}; for (const Y of YEARS) { const on = rows.filter(r => r.Y === Y && r.s[fg] === 1 && has(r.e3)).map(r => r.e3), off = rows.filter(r => r.Y === Y && r.s[fg] === 0 && has(r.e3)).map(r => r.e3); if (on.length >= 3) R.years[Y] = Math.round((median(on) - median(off)) * 1000) / 10; }
  out.flags[fg] = R;
}
// חברות איכות יקרות לפי הכללים מול שאר החברות היקרות: אם הן לא מפגרות, יש הצדקה לתוספת
const md = a => a.length ? Math.round(median(a) * 1000) / 10 : null;
out.quality = { note: 'quality = ROIC >= 20%, FCF >= 80% of profit, share count not growing (split-adjusted); expensive = price above the rules fair value at 10y + 5', groups: {}, yearsQualExpMinusOtherExp: {} };
const grp = { qualExp: r => r.s._qual === 1 && r.s._exp5 === 1, qualCheap: r => r.s._qual === 1 && r.s._exp5 === 0, otherExp: r => r.s._qual === 0 && r.s._exp5 === 1, otherCheap: r => r.s._qual === 0 && r.s._exp5 === 0, qualExpAfterPremium: r => r.s._qual === 1 && r.s._expQ === 1, qualCheapAfterPremium: r => r.s._qual === 1 && r.s._expQ === 0 };
for (const [g, f] of Object.entries(grp)) { const s = rows.filter(f); out.quality.groups[g] = { n: s.length, e1: md(s.map(r => r.e1).filter(has)), e3: md(s.map(r => r.e3).filter(has)), e5: md(s.map(r => r.e5).filter(has)), beat3: s.filter(r => has(r.e3)).length ? Math.round(s.filter(r => has(r.e3) && r.e3 > 0).length / s.filter(r => has(r.e3)).length * 100) : null }; }
for (const Y of YEARS) { const a = rows.filter(r => r.Y === Y && grp.qualExp(r) && has(r.e3)).map(r => r.e3), b = rows.filter(r => r.Y === Y && grp.otherExp(r) && has(r.e3)).map(r => r.e3); if (a.length >= 5 && b.length >= 5) out.quality.yearsQualExpMinusOtherExp[Y] = Math.round((median(a) - median(b)) * 1000) / 10; }
// מרווח ביטחון: מניות שעברו את הבדיקות ונסחרות לפחות m מתחת לשווי ההוגן (ריבית ועוד 5), מול כל מי שעברו באותה שנה
out.mos = {};
for (const m of [0, 0.1, 0.2, 0.3, 0.5]) {
  const byY = {}; let n = 0;
  for (const Y of YEARS) { const ok = rows.filter(r => r.Y === Y && r.ok && has(r.e3) && has(r.gap5)); const a = ok.filter(r => r.gap5 <= -m).map(r => r.e3); n += a.length; if (a.length >= 5 && ok.length >= 10) byY[Y] = Math.round((median(a) - median(ok.map(r => r.e3))) * 1000) / 10; }
  const v = Object.values(byY); out.mos['m' + m * 100] = { n, vsPassers3: byY, mean: v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length * 10) / 10 : null, pos: v.filter(x => x > 0).length, years: v.length };
}
// גודל: שליש קטן, בינוני וגדול לפי שווי השוק בכל שנה
for (const Y of YEARS) { const s = rows.filter(r => r.Y === Y).sort((a, b) => a.mcap - b.mcap); s.forEach((r, i) => { r.size = ['small', 'mid', 'large'][Math.min(2, Math.floor(i * 3 / s.length))]; }); }
// פער בתוך כל שנה בין שתי קבוצות (חציון א פחות חציון ב), על תת־קבוצה של שורות, בטווח k
const within = (sub, isA, isB, k) => { const byY = {}; for (const Y of YEARS) { const s = rows.filter(r => r.Y === Y && sub(r) && has(r[k])), a = s.filter(isA).map(r => r[k]), b = s.filter(isB).map(r => r[k]); if (a.length >= 5 && b.length >= 5) byY[Y] = Math.round((median(a) - median(b)) * 1000) / 10; }
  const v = Object.values(byY); return { mean: v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length * 10) / 10 : null, pos: v.filter(x => x > 0).length, years: v.length, byYear: byY }; };
// יציבות הכללים: תקופה ראשונה מול שנייה, טווח של שנה, 3 ו־5 שנים, ולפי גודל. חיובי = מי שעבר הקדים את מי שנכשל
out.robust = { note: 'within-year median excess return, passed check minus failed check; positive = check helps', checks: {} };
const SUBS = { all: () => true, early: r => r.Y <= 2018, late: r => r.Y >= 2019, small: r => r.size === 'small', mid: r => r.size === 'mid', large: r => r.size === 'large' };
for (const ck of ['ALL', 'lev', 'fcf', 'ocf', 'shares', 'roic', 'roe', 'liq', 'riskchg']) {
  // רק שורות שהבדיקה רצה עליהן
  const ran = ck === 'ALL' ? () => true : r => r.tested.includes(ck), fail = ck === 'ALL' ? r => r.fails.length > 0 : r => ran(r) && r.fails.includes(ck), pass = r => ran(r) && !fail(r);
  const R = {}; for (const [sn, sf] of Object.entries(SUBS)) for (const k of ['e1', 'e3', 'e5']) { if (sn !== 'all' && k !== 'e3' && !(k === 'e1' && (sn === 'early' || sn === 'late'))) continue; R[sn + '_' + k] = within(sf, pass, fail, k); }
  R.failN = rows.filter(fail).length; out.robust.checks[ck] = R;
}
// שינוי בגורמי הסיכון בכמה ספים: מי שהשתנה יותר מהסף מול מי שפחות, 3 שנים
out.riskThresh = {};
for (const th of [0.003, 0.006, 0.012, 0.02, 0.03, 0.05]) { const R = within(r => has(r.riskChg), r => r.riskChg <= th, r => r.riskChg > th, 'e3'); R.overN = rows.filter(r => has(r.riskChg) && r.riskChg > th).length; R.withN = rows.filter(r => has(r.riskChg)).length; out.riskThresh['t' + th * 1000] = R; }
// צמיחה ארוכת טווח בשווי לפי תזרים: בין מי שעברו את הבדיקות, מי שהשווי לפי תזרים מעל המחיר מול מי שמתחת,
// ובדיקת שתי שיטות השווי של האתר (פער של יותר מ־35% בין השווי לפי תזרים לשווי לפי מכפיל)
out.termG = {};
for (const v of ['dcfT25', 'dcfT3', 'dcfT4']) {
  const okv = r => r.ok && has(r.s[v]);
  const gapFlag = r => pos(r.fair5) && Math.abs(r.s[v] * r.mcap / r.fair5 - 1) > 0.35;
  out.termG[v] = {
    shareAbovePrice: Math.round(rows.filter(r => okv(r) && r.s[v] >= 1).length / Math.max(1, rows.filter(okv).length) * 100),
    medianValueToPrice: Math.round(median(rows.filter(okv).map(r => r.s[v])) * 100) / 100,
    aboveVsBelow3: within(okv, r => r.s[v] >= 1, r => r.s[v] < 1, 'e3'),
    aboveVsBelow1: within(okv, r => r.s[v] >= 1, r => r.s[v] < 1, 'e1'),
    gapFlagShare: Math.round(rows.filter(r => okv(r) && gapFlag(r)).length / Math.max(1, rows.filter(r => okv(r) && pos(r.fair5)).length) * 100),
    noGapVsGap3: within(r => okv(r) && pos(r.fair5), r => !gapFlag(r), gapFlag, 'e3'),
  };
}
console.log('termG', JSON.stringify(out.termG));
console.log('riskThresh', JSON.stringify(out.riskThresh));
for (const [ck, R] of Object.entries(out.robust.checks)) console.log('robust', ck.padEnd(8), R.failN, Object.entries(R).filter(([k]) => k !== 'failN').map(([k, x]) => `${k}:${x.mean}(${x.pos}/${x.years})`).join(' '));
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(out, null, 1));
console.log('quality', JSON.stringify(out.quality));
console.log('execGroups', JSON.stringify(out.execGroups));
console.log('mos', JSON.stringify(out.mos));
for (const fg of FLAGS) console.log(fg.padEnd(18), JSON.stringify(out.flags[fg]));
for (const set of Object.keys(out.sets)) { console.log('==', set); for (const v of VARS) { const R = out.sets[set][v]; console.log(v.padEnd(10), 'Q1..Q5 3y', R.q.e3.map(q => q.med).join(' / '), '| IC3', R.ic.e3, '| IC1', R.ic.e1, '| Q1-Q5 by year', JSON.stringify(R.years)); } }
