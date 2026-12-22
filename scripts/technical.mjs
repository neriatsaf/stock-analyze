// בדיקה לאחור של אותות טכניים על מחירי סוף החודש שכבר במטמון (Tiingo, מותאמים לפיצולים ולדיבידנדים).
// רץ ב־GitHub Actions אחרי שחזור המטמון. כותב רק סיכומים, בלי מחירים ובלי תשואות של מניה בודדת.
// Technical-signal backtest on cached month-end adjusted closes. Writes summaries only.
//
// Design (point in time):
// - Signal at month t uses closes up to and including month t only. Holding starts at close of t.
//   (Only month-end closes exist, so trading at the same close is an approximation; momentum skips the last month.)
// - Cross-sectional quintiles each month (Q5 = highest signal). Equal weight.
// - Holding h = 1, 3, 6, 12 months via overlapping cohorts (Jegadeesh-Titman): each month 1/h of the book is replaced.
// - Returns are compared with SPY over the same month. Costs: 10 and 20 bps one way, charged on traded weight.
// - Reported for every signal tested (no cherry-picking), with per-year results and a random-portfolio check.
// - Universe: the fixed list in _list.json (today's ~499 largest): survivorship bias applies.
import fs from 'node:fs';
import path from 'node:path';

const PXDIR = process.env.BT_PRICES || '.cache/prices';
const OUT = process.env.BT_OUT || 'data/backtest/technical';
const PICKS = process.env.BT_PICKS || 'data/backtest/picks.json';
const HOLD = [1, 3, 6, 12];
const COSTS = [0, 10, 20];
const SEED = 12345;

// ---------- data ----------
const ymAdd = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + k, 1)); return d.toISOString().slice(0, 7); };
const has = x => typeof x === 'number' && isFinite(x);
function load() {
  const list = JSON.parse(fs.readFileSync(path.join(PXDIR, '_list.json'), 'utf8'));
  const px = {};
  for (const t of list) {
    const f = path.join(PXDIR, t.replace(/[^A-Z0-9.]/g, '') + '.json');
    if (!fs.existsSync(f)) continue;
    const m = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (Object.keys(m).length) px[t] = m;
  }
  if (!px.SPY) throw new Error('no SPY prices in cache');
  const all = new Set(); for (const t in px) for (const k in px[t]) all.add(k);
  const months = [...all].sort();
  // the last month may be partial (fetched mid-month); drop it unless BT_KEEP_LAST
  if (!process.env.BT_KEEP_LAST) months.pop();
  return { px, months, tickers: Object.keys(px).filter(t => t !== 'SPY') };
}

// ---------- signals: each returns a number or null, using closes up to month index i ----------
const series = (m, months, i, n) => { const a = []; for (let k = i - n + 1; k <= i; k++) { const v = k >= 0 ? m[months[k]] : undefined; if (!has(v) || v <= 0) return null; a.push(v); } return a; };
const ema = (a, n) => { const k = 2 / (n + 1); let e = a[0]; const out = [e]; for (let i = 1; i < a.length; i++) { e = a[i] * k + e * (1 - k); out.push(e); } return out; };
export const SIGNALS = {
  // 1. momentum: return from t-12 to t-1 (skip the last month)
  mom12_1: (m, M, i) => { const a = series(m, M, i, 13); return a ? a[11] / a[0] - 1 : null; },
  // 2. nearness to the 52-week high (month-end approximation): close / max of last 12 closes
  high52: (m, M, i) => { const a = series(m, M, i, 12); return a ? a[11] / Math.max(...a) : null; },
  // 3. trend: close relative to its 10-month average
  ma10: (m, M, i) => { const a = series(m, M, i, 10); return a ? a[9] / (a.reduce((s, x) => s + x, 0) / 10) - 1 : null; },
  // 4. short-term reversal: minus last month's return (high = last month's losers)
  rev1: (m, M, i) => { const a = series(m, M, i, 2); return a ? -(a[1] / a[0] - 1) : null; },
  // 5. oversold: minus monthly RSI(14), Wilder smoothing on 30 months (high = most oversold)
  rsi14_low: (m, M, i) => {
    const a = series(m, M, i, 30); if (!a) return null;
    let g = 0, l = 0; for (let k = 1; k <= 14; k++) { const d = a[k] - a[k - 1]; g += Math.max(d, 0); l += Math.max(-d, 0); }
    g /= 14; l /= 14; for (let k = 15; k < a.length; k++) { const d = a[k] - a[k - 1]; g = (g * 13 + Math.max(d, 0)) / 14; l = (l * 13 + Math.max(-d, 0)) / 14; }
    const rsi = l === 0 ? 100 : 100 - 100 / (1 + g / l); return -rsi;
  },
  // 6. MACD(12,26,9) histogram on monthly closes, scaled by price (high = strongest upward cross)
  macd_hist: (m, M, i) => {
    const a = series(m, M, i, 45); if (!a) return null;
    const e12 = ema(a, 12), e26 = ema(a, 26); const macd = e12.map((v, k) => v - e26[k]); const sig = ema(macd.slice(25), 9);
    return (macd[macd.length - 1] - sig[sig.length - 1]) / a[a.length - 1];
  }
};

// ---------- helpers ----------
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const sd = a => { if (a.length < 2) return null; const mu = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - mu) ** 2, 0) / (a.length - 1)); };
const tstat = a => { const s = sd(a); return s ? mean(a) / (s / Math.sqrt(a.length)) : null; };
const ann = x => has(x) ? Math.pow(1 + x, 12) - 1 : null;
const r4 = x => has(x) ? Math.round(x * 10000) / 10000 : null;
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const monthRet = (m, M, i) => { const a = m[M[i]], b = m[M[i + 1]]; return has(a) && has(b) && a > 0 && b > 0 ? b / a - 1 : null; };
function maxDD(rets) { let v = 1, peak = 1, dd = 0; for (const r of rets) { v *= 1 + r; peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); } return dd; }

// quintile cohorts for one signal: cohorts[i] = [Q1..Q5] arrays of tickers formed at month i
const shRand = (a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(777);
function cohorts(D, sig, filter) {
  const out = [];
  for (let i = 0; i < D.months.length - 1; i++) {
    const v = [];
    for (const t of D.tickers) { if (filter && !filter(t, D.months[i])) continue; const x = sig(D.px[t], D.months, i); if (has(x) && has(monthRet(D.px[t], D.months, i))) v.push([t, x]); }
    if (v.length < 25) { out.push(null); continue; }
    // ערבוב לפני המיון, כדי ששוויון לא יוכרע לפי סדר הרשימה (הגודל של היום)
    for (let k = v.length - 1; k > 0; k--) { const j = Math.floor(shRand() * (k + 1)); [v[k], v[j]] = [v[j], v[k]]; }
    v.sort((a, b) => a[1] - b[1]);
    const q = [[], [], [], [], []]; v.forEach(([t], k) => q[Math.min(4, Math.floor(k * 5 / v.length))].push(t));
    out.push(q);
  }
  return out;
}
const overlap = (a, b) => { if (!a || !b || !a.length) return 0; const s = new Set(b); return a.filter(t => s.has(t)).length / a.length; };

// monthly returns of quintile qi with holding h (overlapping cohorts), gross and traded weight per month
function strat(D, C, qi, h) {
  const rows = [];
  for (let i = h - 1; i < D.months.length - 1; i++) {
    const live = []; for (let k = i - h + 1; k <= i; k++) if (C[k]) live.push(C[k][qi]);
    if (live.length < h) continue;
    const coh = live.map(names => mean(names.map(t => monthRet(D.px[t], D.months, i)).filter(has)));
    if (coh.some(x => !has(x))) continue;
    const prev = i - h >= 0 && C[i - h] ? C[i - h][qi] : null;
    const traded = (1 / h) * (1 - overlap(C[i][qi], prev)) * 2; // sell old cohort + buy new cohort
    rows.push({ ym: D.months[i + 1], r: mean(coh), traded, spy: monthRet(D.px.SPY, D.months, i) });
  }
  return rows;
}
function summarize(rows, costBps, key = 'r') {
  const ex = rows.map(x => x[key] - x.traded * costBps / 1e4 - x.spy);
  const byYear = {}; rows.forEach((x, k) => { const y = x.ym.slice(0, 4); (byYear[y] = byYear[y] || []).push(ex[k]); });
  const yr = Object.fromEntries(Object.entries(byYear).map(([y, a]) => [y, r4(a.reduce((p, r) => p * (1 + r), 1) - 1)]));
  const posYears = Object.values(yr).filter(v => v > 0).length;
  return { n: rows.length, exAnn: r4(ann(mean(ex))), t: r4(tstat(ex)), posYears, years: Object.keys(yr).length, byYear: yr, turnoverAnn: r4(mean(rows.map(x => x.traded)) * 12) };
}

// random same-size portfolios each month (h = 1), to see whether the top quintile beats luck
function randomCheck(D, C, qi, trials = 500) {
  const real = strat(D, C, qi, 1); const target = mean(real.map(x => x.r - x.spy));
  const rand = rng(SEED); const res = [];
  for (let k = 0; k < trials; k++) {
    const ex = [];
    for (let i = 0; i < D.months.length - 1; i++) {
      if (!C[i]) continue; const pool = C[i].flat(); const n = C[i][qi].length; const pick = [];
      const used = new Set(); while (pick.length < n && used.size < pool.length) { const t = pool[Math.floor(rand() * pool.length)]; if (!used.has(t)) { used.add(t); pick.push(t); } }
      const r = mean(pick.map(t => monthRet(D.px[t], D.months, i)).filter(has)); const s = monthRet(D.px.SPY, D.months, i);
      if (has(r) && has(s)) ex.push(r - s);
    }
    res.push(mean(ex));
  }
  return { pctBeat: r4(res.filter(x => x < target).length / res.length) };
}

// market timing: hold SPY when it is above its 10-month average, else cash (0%)
function marketTiming(D) {
  const M = D.months, m = D.px.SPY; const rows = []; let prevIn = null;
  for (let i = 9; i < M.length - 1; i++) {
    const a = series(m, M, i, 10); const r = monthRet(m, M, i); if (!a || !has(r)) continue;
    const inMkt = a[9] > a.reduce((s, x) => s + x, 0) / 10;
    const switched = prevIn !== null && prevIn !== inMkt; prevIn = inMkt;
    rows.push({ ym: M[i + 1], bh: r, tm: inMkt ? r : 0, switched });
  }
  const out = {};
  for (const c of COSTS) {
    const tm = rows.map(x => x.tm - (x.switched ? c / 1e4 : 0));
    out['cost' + c] = { annRet: r4(ann(mean(tm))), vol: r4(sd(tm) * Math.sqrt(12)), maxDD: r4(maxDD(tm)), switches: rows.filter(x => x.switched).length };
  }
  const bh = rows.map(x => x.bh);
  out.buyHold = { annRet: r4(ann(mean(bh))), vol: r4(sd(bh) * Math.sqrt(12)), maxDD: r4(maxDD(bh)) };
  out.monthsOut = rows.filter(x => x.tm === 0).length; out.months = rows.length;
  out.note = 'cash earns 0% here, which understates timing in 2022-2026 when T-bills paid 4-5%';
  return out;
}

export function run(D) {
  const res = { upd: new Date().toISOString(), from: D.months[0], to: D.months[D.months.length - 1], stocks: D.tickers.length, signals: {}, timing: null, combo: null,
    notes: ['survivorship: universe is today\'s largest ~499, so past losers that later shrank or died are missing; this flatters reversal and oversold signals and hurts momentum',
      'month-end closes only: daily RSI/MACD/support-resistance cannot be tested; monthly versions are used', 'equal weight, quintiles, SPY as benchmark, no shorting costs or borrow fees'] };
  for (const [name, sig] of Object.entries(SIGNALS)) {
    const C = cohorts(D, sig); const S = {};
    for (const h of HOLD) {
      const q = [0, 1, 2, 3, 4].map(qi => strat(D, C, qi, h));
      const ls = q[4].map((x, k) => ({ ym: x.ym, r: x.r - q[0][k].r, traded: x.traded + q[0][k].traded, spy: 0 }));
      S['h' + h] = {
        quintilesExAnn: q.map(rows => summarize(rows, 0).exAnn),
        top: Object.fromEntries(COSTS.map(c => ['cost' + c, summarize(q[4], c)])),
        longShort: Object.fromEntries(COSTS.map(c => ['cost' + c, summarize(ls, c)]))
      };
    }
    S.randomTop = randomCheck(D, C, 4);
    res.signals[name] = S;
  }
  res.timing = marketTiming(D);
  // combination with the analyzer: stocks that passed the fundamental checks at year-end Y, held during Y+1
  if (fs.existsSync(PICKS)) {
    const picks = JSON.parse(fs.readFileSync(PICKS, 'utf8')); const pass = new Set(picks.map(p => p.t + '|' + p.Y));
    const isPass = (t, ym) => pass.has(t + '|' + (Number(ym.slice(0, 4)) - (ym.slice(5) === '12' ? 0 : 1)));
    const C = cohorts(D, SIGNALS.mom12_1, isPass); const Ct = cohorts(D, SIGNALS.ma10, isPass);
    const all = []; for (let i = 0; i < D.months.length - 1; i++) { const names = D.tickers.filter(t => isPass(t, D.months[i]) && has(monthRet(D.px[t], D.months, i))); all.push(names.length >= 10 ? [names, [], [], [], names] : null); }
    res.combo = { note: 'within stocks that passed the analyzer\'s fundamental checks (picks.json, years 2015-2023)',
      passersH1: summarize(strat(D, all, 4, 1), 10), passersTopMomH3: summarize(strat(D, C, 4, 3), 10), passersLowMomH3: summarize(strat(D, C, 0, 3), 10),
      passersUptrendH3: summarize(strat(D, Ct, 4, 3), 10), passersDowntrendH3: summarize(strat(D, Ct, 0, 3), 10) };
  }
  return res;
}

if (!process.env.BT_NO_RUN) {
  const D = load();
  const res = run(D);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(res, null, 1));
  const line = (n, s) => `${n.padEnd(11)} h1 top ${s.h1.top.cost10.exAnn} (t ${s.h1.top.cost10.t}) LS ${s.h1.longShort.cost10.exAnn} | h3 top ${s.h3.top.cost10.exAnn} LS ${s.h3.longShort.cost10.exAnn} yrs+ ${s.h3.longShort.cost10.posYears}/${s.h3.longShort.cost10.years} | h12 LS ${s.h12.longShort.cost10.exAnn} | rand ${s.randomTop.pctBeat}`;
  console.log(`months ${res.from}..${res.to}, stocks ${res.stocks}`);
  for (const [n, s] of Object.entries(res.signals)) console.log(line(n, s));
  console.log('timing', JSON.stringify(res.timing));
  console.log('combo', JSON.stringify(res.combo));
}
