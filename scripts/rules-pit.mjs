// January rerun of the analyzer-rules backtest without survivorship bias, plus the distress (Altman Z'') and
// manipulation (Beneish M) scores. Uses the analyzer's own evalAt from scripts/backtest.mjs unchanged.
// - Universe in year Y = S&P 500 members at the end of December Y (point in time).
// - Return = December Y to December Y+1, vs SPY. A series that ends early exits at its last price (base) or
//   at -30% after a fall of more than 50% over its last 12 months (sensitivity 'dist30').
// - Comparison inside each year: median excess of group A minus group B (at least 5 stocks on each side), then the
//   mean over years with a t-statistic. Years do not overlap (1-year returns).
// - Development years Y = 2014..2020, holdout Y = 2021..2025, fixed before any result is seen.
// Writes summaries only.
import fs from 'node:fs';
import path from 'node:path';
import { loadMembership, loadPriceMap, loadPriceValid, loadPrices } from './pit.mjs';
import { altmanZpp, beneishM } from './scores.mjs';
process.env.BT_NO_RUN = '1';
const { evalAt } = await import(process.env.BT_RULES || './backtest.mjs');

const MEMBERS = process.env.BT_MEMBERS || 'data/backtest/jan/sp500-monthly-2014-2026.json';
const DIRS = (process.env.BT_PRICES || '.cache/prices,.cache/prices-pit').split(',');
const PMAP = process.env.BT_PMAP || 'data/backtest/jan/tiingo-map.json';
const EXTRA = process.env.BT_EXTRA || 'data/backtest/jan/facts-extra';
const EDGAR = (process.env.BT_EDGAR || 'data/edgar-pit,data/edgar').split(',');
const OUT = process.env.BT_OUT || 'data/backtest/jan';
const DEVY = [2014, 2015, 2016, 2017, 2018, 2019, 2020], HOLDY = [2021, 2022, 2023, 2024, 2025];
const has = x => typeof x === 'number' && isFinite(x);
const median = a => { const s = a.filter(has).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const sd = a => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const r3 = x => has(x) ? Math.round(x * 1000) / 1000 : null;

function loadCo(t, alt) {
  for (const tk of [t, alt].filter(Boolean)) for (const d of EDGAR) {
    const f = path.join(d, tk + '.json');
    if (fs.existsSync(f)) { const c = JSON.parse(fs.readFileSync(f, 'utf8')); if (typeof c.sic === 'number' && Array.isArray(c.years)) for (const y of c.years) y._sic = c.sic; if (d.includes('pit')) c.pit = true; return c; }
  }
  return null;
}
function extraOf(t, alt) { for (const tk of [t, alt].filter(Boolean)) { const f = path.join(EXTRA, tk + '.json'); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')).years || []; } return []; }
const flOf = t => { const f = path.join('data/filings', t + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).years || {} : null; };

// 12-month return from Dec Y with delisting handling
function ret1(m, Y, mode) {
  const a = m[`${Y}-12`]; if (!(a > 0)) return null;
  const end = `${Y + 1}-12`; if (m[end] > 0) return m[end] / a - 1;
  const ks = Object.keys(m).filter(k => k > `${Y}-12` && k <= end && m[k] > 0).sort();
  const laterAny = Object.keys(m).some(k => k > end && m[k] > 0);
  if (laterAny) return null;               // gap in data, not an end
  const lastK = ks.length ? ks[ks.length - 1] : `${Y}-12`, lastP = m[lastK];
  let r = lastP / a - 1;
  if (mode === 'dist30') { const [yy, mm] = lastK.split('-').map(Number); const k12 = `${yy - 1}-${String(mm).padStart(2, '0')}`; if (m[k12] > 0 && lastP / m[k12] - 1 < -0.5) r = (1 + r) * 0.7 - 1; }
  return r;
}
// the latest annual values filed by the end of year Y, with the year before (for M)
function scoresAt(c, extra, Y) {
  const D = `${Y}-12-31`;
  const ys = (c.years || []).filter(y => (y.filed ? y.filed <= D : y.end <= new Date(Date.UTC(Y, 11, 31) - 90 * 864e5).toISOString().slice(0, 10))).sort((a, b) => a.end < b.end ? -1 : 1);
  if (!ys.length) return {};
  const ex = Object.fromEntries(extra.filter(e => !e.filed || e.filed <= D).map(e => [e.end, e]));
  const merge = y => ({ ...y, ...(ex[y.end] || {}), filed: y.filed });
  const t = merge(ys[ys.length - 1]), p = ys.length > 1 ? merge(ys[ys.length - 2]) : null;
  const z = altmanZpp(t, c.sic), m = p ? beneishM(t, p, c.sic) : null;
  return { z: z && z.zone, mflag: m ? m.flag : null };
}

export function compute(rows, years) {
  const groups = {
    allPass_vs_anyFail: [r => !r.fails.length, r => r.fails.length > 0],
    distress_vs_notDistress: [r => r.z === 'distress', r => r.z && r.z !== 'distress'],
    safe_vs_distress: [r => r.z === 'safe', r => r.z === 'distress'],
    mFlag_vs_noFlag: [r => r.mflag === true, r => r.mflag === false]
  };
  const checks = [...new Set(rows.flatMap(r => r.tested || []))];
  for (const ck of checks) groups['pass_' + ck + '_vs_fail'] = [r => (r.tested || []).includes(ck) && !r.fails.includes(ck), r => r.fails.includes(ck)];
  const out = {};
  for (const mode of ['base', 'dist30']) {
    out[mode] = {};
    for (const [g, [A, B]] of Object.entries(groups)) {
      const byY = {}, nA = {}, nB = {};
      for (const Y of years) {
        const s = rows.filter(r => r.Y === Y && has(r['ex_' + mode]));
        const a = s.filter(A).map(r => r['ex_' + mode]), b = s.filter(B).map(r => r['ex_' + mode]);
        nA[Y] = a.length; nB[Y] = b.length;
        if (a.length >= 5 && b.length >= 5) byY[Y] = r3(median(a) - median(b));
      }
      const v = Object.values(byY), s = sd(v);
      out[mode][g] = { mean: r3(mean(v)), t: s ? r3(mean(v) / (s / Math.sqrt(v.length))) : null, pos: v.filter(x => x > 0).length, years: v.length, byYear: byY, nA, nB };
    }
  }
  return out;
}

if (!process.env.RULES_NO_RUN) {
  const members = loadMembership(MEMBERS), pmap = loadPriceMap(PMAP);
  const { px } = loadPrices(DIRS, members, pmap, loadPriceValid(PMAP));
  if (!px.SPY) throw new Error('no SPY prices');
  const rows = []; const cov = {};
  for (const Y of [...DEVY, ...HOLDY]) {
    const mem = members[`${Y}-12`]; if (!mem) continue;
    cov[Y] = { members: mem.size, withPrice: 0, withRules: 0, withZ: 0, withM: 0 };
    for (const t of mem) {
      const p = px[t]; if (!p) continue; cov[Y].withPrice++;
      const c = loadCo(t, pmap[t]); if (!c) continue;
      let r = null; try { r = evalAt(c, Y, p, 10, flOf(c.t)); } catch { r = null; }
      if (!r) continue; cov[Y].withRules++;
      const sc = scoresAt(c, extraOf(t, pmap[t]), Y);
      if (sc.z) cov[Y].withZ++; if (sc.mflag != null) cov[Y].withM++;
      const b = ret1(px.SPY, Y, 'base');
      const row = { t, Y, fails: r.fails, tested: r.tested, z: sc.z, mflag: sc.mflag };
      for (const mode of ['base', 'dist30']) { const x = ret1(p, Y, mode); row['ex_' + mode] = has(x) && has(b) ? x - b : null; }
      rows.push(row);
    }
  }
  const res = { upd: new Date().toISOString(), devYears: DEVY, holdoutYears: HOLDY, coverage: cov, dev: compute(rows, DEVY), holdout: compute(rows, HOLDY) };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'rules-pit-results.json'), JSON.stringify(res, null, 1));
  console.log('coverage', JSON.stringify(cov));
  for (const [g, x] of Object.entries(res.dev.base)) console.log(g.padEnd(34), 'DEV', x.mean, 't', x.t, `${x.pos}/${x.years}`, '| HOLD', res.holdout.base[g].mean, 't', res.holdout.base[g].t);
}
