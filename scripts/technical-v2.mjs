// January rerun of the technical-signal backtest, without survivorship bias.
// Differences from technical.mjs (v1):
// - Universe at month t = the S&P 500 members at the end of month t (point in time), not today's largest 499.
// - Ties are broken by a hash of ticker and month (v1 kept list order = today's size, a small look-ahead).
// - A stock that leaves the index stays in the portfolio until its holding period ends (exit is not known in advance).
// - When a price series ends (delisting): base case exits at the last price; sensitivity applies -30% if the stock
//   fell more than 50% over its last 12 months (a proxy for a distress delisting). Both are reported.
// - Results are split into a development period and a holdout period fixed in pit.mjs before any result is seen.
// Writes summaries only.
import fs from 'node:fs';
import path from 'node:path';
import { loadMembership, loadPriceMap, loadPriceValid, loadPrices, coverage, tieKey, DEV, HOLDOUT, inPeriod } from './pit.mjs';

const MEMBERS = process.env.BT_MEMBERS || 'data/backtest/jan/sp500-monthly-2014-2026.json';
const DIRS = (process.env.BT_PRICES || '.cache/prices,.cache/prices-pit').split(',');
const PMAP = process.env.BT_PMAP || 'data/backtest/jan/tiingo-map.json';
const OUT = process.env.BT_OUT || 'data/backtest/jan';
const HOLD = [1, 3, 6, 12], COSTS = [0, 10, 20];
const has = x => typeof x === 'number' && isFinite(x);

const series = (m, M, i, n) => { const a = []; for (let k = i - n + 1; k <= i; k++) { const v = k >= 0 ? m[M[k]] : undefined; if (!has(v) || v <= 0) return null; a.push(v); } return a; };
const ema = (a, n) => { const k = 2 / (n + 1); let e = a[0]; const out = [e]; for (let i = 1; i < a.length; i++) { e = a[i] * k + e * (1 - k); out.push(e); } return out; };
export const SIGNALS = {
  mom12_1: (m, M, i) => { const a = series(m, M, i, 13); return a ? a[11] / a[0] - 1 : null; },
  high52: (m, M, i) => { const a = series(m, M, i, 12); return a ? a[11] / Math.max(...a) : null; },
  ma10: (m, M, i) => { const a = series(m, M, i, 10); return a ? a[9] / (a.reduce((s, x) => s + x, 0) / 10) - 1 : null; },
  rev1: (m, M, i) => { const a = series(m, M, i, 2); return a ? -(a[1] / a[0] - 1) : null; },
  rsi14_low: (m, M, i) => {
    const a = series(m, M, i, 30); if (!a) return null;
    let g = 0, l = 0; for (let k = 1; k <= 14; k++) { const d = a[k] - a[k - 1]; g += Math.max(d, 0); l += Math.max(-d, 0); }
    g /= 14; l /= 14; for (let k = 15; k < a.length; k++) { const d = a[k] - a[k - 1]; g = (g * 13 + Math.max(d, 0)) / 14; l = (l * 13 + Math.max(-d, 0)) / 14; }
    return -(l === 0 ? 100 : 100 - 100 / (1 + g / l));
  },
  macd_hist: (m, M, i) => {
    const a = series(m, M, i, 45); if (!a) return null;
    const e12 = ema(a, 12), e26 = ema(a, 26); const macd = e12.map((v, k) => v - e26[k]); const sig = ema(macd.slice(25), 9);
    return (macd[macd.length - 1] - sig[sig.length - 1]) / a[a.length - 1];
  }
};
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const sd = a => { if (a.length < 2) return null; const mu = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - mu) ** 2, 0) / (a.length - 1)); };
const tstat = a => { const s = sd(a); return s ? mean(a) / (s / Math.sqrt(a.length)) : null; };
const ann = x => has(x) ? Math.pow(1 + x, 12) - 1 : null;
const r4 = x => has(x) ? Math.round(x * 10000) / 10000 : null;
function maxDD(rets) { let v = 1, peak = 1, dd = 0; for (const r of rets) { v *= 1 + r; peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); } return dd; }

// month return i -> i+1 with delisting handling. mode 'base' | 'dist30'
function monthRet(m, M, i, mode) {
  const a = m[M[i]], b = m[M[i + 1]];
  if (has(a) && a > 0 && has(b) && b > 0) return b / a - 1;
  if (!(has(a) && a > 0)) return null;
  // series ends at i? (no later price at all)
  for (let k = i + 1; k < M.length; k++) if (has(m[M[k]])) return null; // a gap, not an end
  if (i + 1 >= M.length) return null;
  if (mode === 'dist30') { const p12 = i >= 12 ? m[M[i - 12]] : null; if (has(p12) && p12 > 0 && a / p12 - 1 < -0.5) return -0.3; }
  return 0;
}

export function build(px, members) {
  const months = Object.keys(px.SPY).sort();
  return { px, months, members, tickers: Object.keys(px).filter(t => t !== 'SPY') };
}

function cohorts(D, sig, filter) {
  const out = [];
  for (let i = 0; i < D.months.length - 1; i++) {
    const ym = D.months[i], mem = D.members[ym];
    if (!mem) { out.push(null); continue; }
    const v = [];
    for (const t of mem) {
      if (!D.px[t] || (filter && !filter(t, ym))) continue;
      const x = sig(D.px[t], D.months, i);
      if (has(x) && has(D.px[t][ym])) v.push([t, x, 0]);
    }
    if (v.length < 25) { out.push(null); continue; }
    for (const e of v) e[2] = tieKey(e[0], ym);
    v.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
    const q = [[], [], [], [], []]; v.forEach(([t], k) => q[Math.min(4, Math.floor(k * 5 / v.length))].push(t));
    out.push(q);
  }
  return out;
}
const overlap = (a, b) => { if (!a || !b || !a.length) return 0; const s = new Set(b); return a.filter(t => s.has(t)).length / a.length; };

// overlapping cohorts; a cohort keeps its names until its holding period ends; dropped names (no price) leave at 0 / -30%
function strat(D, C, qi, h, mode) {
  const rows = [];
  for (let i = h - 1; i < D.months.length - 1; i++) {
    const live = []; for (let k = i - h + 1; k <= i; k++) if (C[k]) live.push(C[k][qi]);
    if (live.length < h) continue;
    const coh = live.map(names => mean(names.map(t => monthRet(D.px[t], D.months, i, mode)).filter(has)));
    if (coh.some(x => !has(x))) continue;
    const spy = monthRet(D.px.SPY, D.months, i, 'base'); if (!has(spy)) continue;
    const prev = i - h >= 0 && C[i - h] ? C[i - h][qi] : null;
    rows.push({ fm: D.months[i], ym: D.months[i + 1], r: mean(coh), traded: (1 / h) * (1 - overlap(C[i][qi], prev)) * 2, spy });
  }
  return rows;
}
function summarize(rows, costBps) {
  const ex = rows.map(x => x.r - x.traded * costBps / 1e4 - x.spy);
  const byYear = {}; rows.forEach((x, k) => { const y = x.ym.slice(0, 4); (byYear[y] = byYear[y] || []).push(ex[k]); });
  const yr = Object.fromEntries(Object.entries(byYear).map(([y, a]) => [y, r4(a.reduce((p, r) => p * (1 + r), 1) - 1)]));
  return { n: rows.length, exAnn: r4(ann(mean(ex))), t: r4(tstat(ex)), posYears: Object.values(yr).filter(v => v > 0).length, years: Object.keys(yr).length, byYear: yr, turnoverAnn: r4(mean(rows.map(x => x.traded)) * 12) };
}
const split = (rows, p) => rows.filter(x => inPeriod(x.fm, p));

function marketTiming(D) {
  const M = D.months, m = D.px.SPY; const rows = []; let prevIn = null;
  for (let i = 9; i < M.length - 1; i++) {
    const a = series(m, M, i, 10); const r = monthRet(m, M, i, 'base'); if (!a || !has(r)) continue;
    const inMkt = a[9] > a.reduce((s, x) => s + x, 0) / 10; const switched = prevIn !== null && prevIn !== inMkt; prevIn = inMkt;
    rows.push({ fm: M[i], bh: r, tm: inMkt ? r : 0, switched });
  }
  const out = {};
  for (const [name, p] of [['dev', DEV], ['holdout', HOLDOUT]]) {
    const rr = rows.filter(x => inPeriod(x.fm, p)); const tm = rr.map(x => x.tm - (x.switched ? 10 / 1e4 : 0)), bh = rr.map(x => x.bh);
    out[name] = { timing: { annRet: r4(ann(mean(tm))), vol: r4(sd(tm) * Math.sqrt(12)), maxDD: r4(maxDD(tm)) }, buyHold: { annRet: r4(ann(mean(bh))), vol: r4(sd(bh) * Math.sqrt(12)), maxDD: r4(maxDD(bh)) }, monthsOut: rr.filter(x => x.tm === 0).length, months: rr.length };
  }
  out.note = 'cash earns 0%; 10 bps per switch';
  return out;
}

export function run(D) {
  const res = { upd: new Date().toISOString(), months: [D.months[0], D.months[D.months.length - 1]], dev: DEV, holdout: HOLDOUT, signals: {} };
  for (const [name, sig] of Object.entries(SIGNALS)) {
    const C = cohorts(D, sig); const S = {};
    for (const h of HOLD) for (const mode of ['base', 'dist30']) {
      const q = [0, 1, 2, 3, 4].map(qi => strat(D, C, qi, h, mode));
      const ls = q[4].map((x, k) => ({ ...x, r: x.r - q[0][k].r, traded: x.traded + q[0][k].traded, spy: 0 }));
      const key = `h${h}_${mode}`;
      S[key] = {};
      for (const [pn, p] of [['dev', DEV], ['holdout', HOLDOUT]]) {
        S[key][pn] = {
          quintilesExAnn: q.map(rows => summarize(split(rows, p), 0).exAnn),
          top: Object.fromEntries(COSTS.map(c => ['cost' + c, summarize(split(q[4], p), c)])),
          longShort: Object.fromEntries(COSTS.map(c => ['cost' + c, summarize(split(ls, p), c)]))
        };
      }
    }
    res.signals[name] = S;
  }
  res.timing = marketTiming(D);
  return res;
}

if (!process.env.BT_NO_RUN) {
  const members = loadMembership(MEMBERS); const pmap = loadPriceMap(PMAP);
  const { px, missing } = loadPrices(DIRS, members, pmap, loadPriceValid(PMAP));
  if (!px.SPY) throw new Error('no SPY prices');
  const D = build(px, members);
  // drop the last (possibly partial) month
  if (!process.env.BT_KEEP_LAST) D.months.pop();
  const cov = coverage(members, px);
  const res = run(D); res.coverage = { memberMonths: Math.round(cov.share * 1000) / 1000, byYear: cov.byYear, missingTickers: missing.length };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'technical-v2-results.json'), JSON.stringify(res, null, 1));
  console.log('coverage', JSON.stringify(res.coverage));
  for (const [n, s] of Object.entries(res.signals)) {
    const a = s.h1_base.dev.longShort.cost10, b = s.h3_base.dev.longShort.cost10, c = s.h3_base.holdout.longShort.cost10;
    console.log(`${n.padEnd(10)} DEV h1 LS ${a.exAnn} t ${a.t} | DEV h3 LS ${b.exAnn} t ${b.t} yrs+ ${b.posYears}/${b.years} | HOLDOUT h3 LS ${c.exAnn} t ${c.t}`);
  }
  console.log('timing', JSON.stringify(res.timing));
}
