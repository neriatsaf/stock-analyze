// Pre-registered test (preregistration-v2.md): do companies with a high analyzer score fall less, in the 12 months
// after formation, than low-score companies in the same sector? Formation at the end of December Y, Y = 2015..2025.
// - Universe: S&P 500 members at the end of December Y (point in time), companies that later left included.
// - Score: share of the numeric rules evalAt applied to the company (r.tested) that it passed. At least 4 rules.
// - Sector: SIC code -> Fama-French 12 industries. A sector-year counts with at least 9 companies.
// - Primary: max drawdown, Dec Y .. Dec Y+1, month-end total-return prices. Gap = median(top third) - median(bottom third).
//   Year value = mean over counted sectors. Test: two-sided t over the 11 years, p < 0.05, same sign in 2015-2020 and
//   2021-2025, and same sign without formation year 2019 (the 2020 crash).
// - Secondary (descriptive): share with drawdown <= -30%, and the gap with means.
// - Sanity: median size and beta per third; yearly regression of drawdown on score, log size, beta, sector dummies.
// Writes summaries only (no prices).
import fs from 'node:fs';
import path from 'node:path';
import { loadMembership, loadPriceMap, loadPriceValid, loadPrices, tieKey } from './pit.mjs';
process.env.BT_NO_RUN = '1';
const { evalAt } = await import(process.env.BT_RULES || './backtest.mjs');

const MEMBERS = process.env.BT_MEMBERS || 'data/backtest/jan/sp500-monthly-2014-2026.json';
const DIRS = (process.env.BT_PRICES || '.cache/prices,.cache/prices-pit').split(',');
const PMAP = process.env.BT_PMAP || 'data/backtest/jan/tiingo-map.json';
const EDGAR = (process.env.BT_EDGAR || 'data/edgar-pit,data/edgar').split(',');
const FILINGS = process.env.BT_FILINGS || 'data/filings';
const OUT = process.env.BT_OUT || 'data/backtest/jan';
export const YEARS = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025];
export const EARLY = [2015, 2016, 2017, 2018, 2019, 2020], LATE = [2021, 2022, 2023, 2024, 2025], CRASH_Y = 2019;
const MIN_RULES = 4, MIN_SECTOR = 9, DD30 = -0.3;

const has = x => typeof x === 'number' && isFinite(x);
const median = a => { const s = a.filter(has).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const mean = a => { const v = a.filter(has); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const sd = a => { const v = a.filter(has); if (v.length < 2) return null; const m = mean(v); return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)); };
const r4 = x => has(x) ? Math.round(x * 10000) / 10000 : null;

// Fama-French 12 industries from SIC (Ken French's Siccodes12 ranges)
const FF12 = [
  ['NoDur', [[100, 999], [2000, 2399], [2700, 2749], [2770, 2799], [3100, 3199], [3940, 3989]]],
  ['Durbl', [[2500, 2519], [2590, 2599], [3630, 3659], [3710, 3711], [3714, 3714], [3716, 3716], [3750, 3751], [3792, 3792], [3900, 3939], [3990, 3999]]],
  ['Manuf', [[2520, 2589], [2600, 2699], [2750, 2769], [3000, 3099], [3200, 3569], [3580, 3629], [3700, 3709], [3712, 3713], [3715, 3715], [3717, 3749], [3752, 3791], [3793, 3799], [3830, 3839], [3860, 3899]]],
  ['Enrgy', [[1200, 1399], [2900, 2999]]],
  ['Chems', [[2800, 2829], [2840, 2899]]],
  ['BusEq', [[3570, 3579], [3660, 3692], [3694, 3699], [3810, 3829], [7370, 7379]]],
  ['Telcm', [[4800, 4899]]],
  ['Utils', [[4900, 4949]]],
  ['Shops', [[5000, 5999], [7200, 7299], [7600, 7699]]],
  ['Hlth', [[2830, 2839], [3693, 3693], [3840, 3859], [8000, 8099]]],
  ['Money', [[6000, 6999]]]
];
export function ff12(sic) {
  const s = Number(sic); if (!(s > 0)) return null;
  for (const [n, rs] of FF12) for (const [a, b] of rs) if (s >= a && s <= b) return n;
  return 'Other';
}

const ym = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
// max drawdown from the December Y close through the December Y+1 close (or the last price before a delisting)
export function maxDD(p, Y) {
  const a = p[ym(Y, 12)]; if (!(a > 0)) return null;
  let peak = a, dd = 0, n = 0;
  for (let i = 1; i <= 12; i++) {
    const k = i === 12 ? ym(Y + 1, 12) : ym(Y + 1, i), v = p[k];
    if (!(v > 0)) continue;
    n++; if (v > peak) peak = v; const d = v / peak - 1; if (d < dd) dd = d;
  }
  return n ? dd : null;
}
// monthly beta against SPY over the 60 months before Dec Y (at least 24 paired returns)
export function betaAt(p, spy, Y) {
  const xs = [], ys = [];
  for (let i = 59; i >= 0; i--) {
    const d1 = new Date(Date.UTC(Y, 11 - i, 1)), d0 = new Date(Date.UTC(Y, 10 - i, 1));
    const k1 = ym(d1.getUTCFullYear(), d1.getUTCMonth() + 1), k0 = ym(d0.getUTCFullYear(), d0.getUTCMonth() + 1);
    if (p[k1] > 0 && p[k0] > 0 && spy[k1] > 0 && spy[k0] > 0) { ys.push(p[k1] / p[k0] - 1); xs.push(spy[k1] / spy[k0] - 1); }
  }
  if (xs.length < 24) return null;
  const mx = mean(xs), my = mean(ys); let c = 0, v = 0;
  for (let i = 0; i < xs.length; i++) { c += (xs[i] - mx) * (ys[i] - my); v += (xs[i] - mx) ** 2; }
  return v > 0 ? c / v : null;
}
// two-sided p of a t statistic with df degrees of freedom (regularized incomplete beta)
function lgam(z) { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = z, tmp = z + 5.5; tmp -= (z + 0.5) * Math.log(tmp); let ser = 1.000000000190015; for (const c of g) ser += c / ++y; return -tmp + Math.log(2.5066282746310005 * ser / z); }
function betacf(x, a, b) { const qab = a + b, qap = a + 1, qam = a - 1; let c = 1, d = 1 - qab * x / qap; d = 1 / d; let h = d; for (let m = 1; m <= 300; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; c = 1 + aa / c; d = 1 / d; h *= d * c; aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; c = 1 + aa / c; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-12) break; } return h; }
function ibeta(x, a, b) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgam(a + b) - lgam(a) - lgam(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? bt * betacf(x, a, b) / a : 1 - bt * betacf(1 - x, b, a) / b; }
export const pTwo = (t, df) => has(t) ? ibeta(df / (df + t * t), df / 2, 0.5) : null;
export function tTest(v) {
  const x = v.filter(has), n = x.length; if (n < 3) return { n, mean: r4(mean(x)) };
  const m = mean(x), s = sd(x), t = s > 0 ? m / (s / Math.sqrt(n)) : null;
  return { n, mean: r4(m), sd: r4(s), t: r4(t), p: r4(pTwo(t, n - 1)) };
}
// ordinary least squares by normal equations; returns coefficients or null when singular
export function ols(X, y) {
  const k = X[0].length, A = Array.from({ length: k }, () => new Array(k + 1).fill(0));
  for (let i = 0; i < X.length; i++) for (let a = 0; a < k; a++) { A[a][k] += X[i][a] * y[i]; for (let b = 0; b < k; b++) A[a][b] += X[i][a] * X[i][b]; }
  for (let c = 0; c < k; c++) {
    let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    if (Math.abs(A[piv][c]) < 1e-10) return null;
    [A[c], A[piv]] = [A[piv], A[c]];
    for (let r = 0; r < k; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map((row, i) => row[k] / A[i][i]);
}

// rows: { t, Y, score, sector, dd, mcap, beta }
export function analyze(rows) {
  const year = {}, skipped = [], sanity = {}, reg = {};
  for (const Y of YEARS) {
    const s = rows.filter(r => r.Y === Y && has(r.dd) && has(r.score) && r.sector);
    const bySec = {}; for (const r of s) (bySec[r.sector] = bySec[r.sector] || []).push(r);
    const gaps = [], gapsMean = [], gaps30 = [], tops = [], bots = [];
    const secOut = {};
    for (const [sec, list] of Object.entries(bySec)) {
      if (list.length < MIN_SECTOR) { skipped.push({ Y, sec, n: list.length }); continue; }
      const ord = [...list].sort((a, b) => b.score - a.score || tieKey(a.t, String(Y)) - tieKey(b.t, String(Y)));
      const k = Math.floor(ord.length / 3), top = ord.slice(0, k), bot = ord.slice(-k);
      const g = median(top.map(r => r.dd)) - median(bot.map(r => r.dd));
      gaps.push(g); gapsMean.push(mean(top.map(r => r.dd)) - mean(bot.map(r => r.dd)));
      const sh = l => l.filter(r => r.dd <= DD30).length / l.length;
      gaps30.push(sh(top) - sh(bot));
      tops.push(...top); bots.push(...bot);
      secOut[sec] = { n: list.length, gap: r4(g), topScore: r4(median(top.map(r => r.score))), botScore: r4(median(bot.map(r => r.score))) };
    }
    year[Y] = { gap: r4(mean(gaps)), gapMean: r4(mean(gapsMean)), share30Gap: r4(mean(gaps30)), sectors: gaps.length, companies: s.length, sectorsDetail: secOut };
    const sh30 = l => l.length ? l.filter(r => r.dd <= DD30).length / l.length : null;
    sanity[Y] = {
      topMedianMcap: r4(median(tops.map(r => r.mcap))), botMedianMcap: r4(median(bots.map(r => r.mcap))),
      topMedianBeta: r4(median(tops.map(r => r.beta))), botMedianBeta: r4(median(bots.map(r => r.beta))),
      topShare30: r4(sh30(tops)), botShare30: r4(sh30(bots)), topMedianDD: r4(median(tops.map(r => r.dd))), botMedianDD: r4(median(bots.map(r => r.dd)))
    };
    // regression: dd ~ 1 + score + log(mcap) + beta + sector dummies (sectors with at least MIN_SECTOR companies)
    const R = s.filter(r => has(r.beta) && r.mcap > 0 && bySec[r.sector].length >= MIN_SECTOR);
    const secs = [...new Set(R.map(r => r.sector))].sort();
    if (R.length > secs.length + 10) {
      const X = R.map(r => [1, r.score, Math.log(r.mcap), r.beta, ...secs.slice(1).map(q => r.sector === q ? 1 : 0)]);
      const b = ols(X, R.map(r => r.dd));
      const b0 = ols(R.map(r => [1, r.score, ...secs.slice(1).map(q => r.sector === q ? 1 : 0)]), R.map(r => r.dd));
      reg[Y] = { n: R.length, score: b ? r4(b[1]) : null, logMcap: b ? r4(b[2]) : null, beta: b ? r4(b[3]) : null, scoreSectorOnly: b0 ? r4(b0[1]) : null };
    }
  }
  const v = Y => year[Y] && year[Y].gap;
  const all = tTest(YEARS.map(v)), early = mean(EARLY.map(v)), late = mean(LATE.map(v)), noCrash = mean(YEARS.filter(Y => Y !== CRASH_Y).map(v));
  const sg = Math.sign(all.mean || 0);
  const pass = { p: has(all.p) && all.p < 0.05, sameSignBothPeriods: sg !== 0 && Math.sign(early) === sg && Math.sign(late) === sg, notCrashOnly: sg !== 0 && Math.sign(noCrash) === sg };
  pass.all = pass.p && pass.sameSignBothPeriods && pass.notCrashOnly;
  return {
    primary: { ...all, early: r4(early), late: r4(late), withoutFormation2019: r4(noCrash), minDetectable80: has(all.sd) ? r4(0.94 * all.sd) : null, pass },
    secondary: { gapMean: tTest(YEARS.map(Y => year[Y] && year[Y].gapMean)), share30Gap: tTest(YEARS.map(Y => year[Y] && year[Y].share30Gap)) },
    regression: { byYear: reg, score: tTest(YEARS.map(Y => reg[Y] && reg[Y].score)), scoreSectorOnly: tTest(YEARS.map(Y => reg[Y] && reg[Y].scoreSectorOnly)) },
    sanity, year, skippedSectorYears: skipped
  };
}

function loadCo(t, alt) {
  for (const tk of [t, alt].filter(Boolean)) for (const d of EDGAR) {
    const f = path.join(d, tk + '.json');
    if (fs.existsSync(f)) { const c = JSON.parse(fs.readFileSync(f, 'utf8')); if (typeof c.sic === 'number' && Array.isArray(c.years)) for (const y of c.years) y._sic = c.sic; if (d.includes('pit')) c.pit = true; return c; }
  }
  return null;
}
const flOf = t => { const f = path.join(FILINGS, t + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).years || {} : null; };

if (!process.env.DD_NO_RUN) {
  const members = loadMembership(MEMBERS), pmap = loadPriceMap(PMAP);
  const { px } = loadPrices(DIRS, members, pmap, loadPriceValid(PMAP));
  if (!px.SPY) throw new Error('no SPY prices');
  const rows = [], cov = {};
  for (const Y of YEARS) {
    const mem = members[`${Y}-12`]; if (!mem) continue;
    const c0 = cov[Y] = { members: mem.size, withPrice: 0, withRules: 0, minRules: 0, withSector: 0, withDD: 0, withBeta: 0 };
    for (const t of mem) {
      const p = px[t]; if (!p || !(p[`${Y}-12`] > 0)) continue; c0.withPrice++;
      const c = loadCo(t, pmap[t]); if (!c) continue;
      let r = null; try { r = evalAt(c, Y, p, 10, flOf(c.t)); } catch { r = null; }
      if (!r) continue; c0.withRules++;
      const tested = [...new Set(r.tested)]; if (tested.length < MIN_RULES) continue; c0.minRules++;
      const sector = ff12(r.sic ?? c.sic); if (!sector) continue; c0.withSector++;
      const dd = maxDD(p, Y); if (!has(dd)) continue; c0.withDD++;
      const beta = betaAt(p, px.SPY, Y); if (has(beta)) c0.withBeta++;
      const failed = new Set(r.fails.filter(f => tested.includes(f)));
      rows.push({ t, Y, score: (tested.length - failed.size) / tested.length, nRules: tested.length, sector, dd, mcap: r.mcap, beta });
    }
  }
  const res = { upd: new Date().toISOString(), prereg: 'preregistration-v2.md', years: YEARS, coverage: cov, ...analyze(rows) };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'drawdown-results.json'), JSON.stringify(res, null, 1));
  console.log('coverage', JSON.stringify(cov));
  console.log('primary', JSON.stringify(res.primary));
  console.log('secondary', JSON.stringify(res.secondary));
  console.log('regression score', JSON.stringify(res.regression.score), 'sector only', JSON.stringify(res.regression.scoreSectorOnly));
  for (const Y of YEARS) console.log(Y, JSON.stringify({ gap: res.year[Y]?.gap, sectors: res.year[Y]?.sectors, n: res.year[Y]?.companies, ...res.sanity[Y] }));
}
