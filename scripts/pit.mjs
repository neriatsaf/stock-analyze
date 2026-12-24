// Shared point-in-time helpers for the January backtests (technical signals, analyzer rules, distress and manipulation scores).
// - Index membership by month (S&P 500, month-end, from github.com/fja05680/sp500).
// - Ticker -> price file mapping (index tickers as traded on each date; prices may sit under a later ticker).
// - Deterministic tie-break that does not use size or anything known later.
// - Fixed development / holdout split, set before any result is seen (see preregistration-v1.md).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DEV = { from: '2015-01', to: '2021-12' };      // formation months used to judge signals
export const HOLDOUT = { from: '2022-01', to: '2026-11' };  // reported once, after the development verdicts are written

export function loadMembership(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const M = {}; for (const [ym, list] of Object.entries(j.months)) M[ym] = new Set(list.map(t => t.replace(/-/g, '.')));
  return M;
}
// map: index ticker -> price file ticker (identity when absent). Built by tiingo-map.mjs.
export function loadPriceMap(file) { return file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).map || {} : {}; }
// month ranges in which a reused ticker's prices belong to the listed company (see tiingo-map.mjs)
export function loadPriceValid(file) { return file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).valid || {} : {}; }

// all price series available, keyed by the INDEX ticker; a price file may serve several index tickers (renames)
export function loadPrices(dirs, membership, pmap, valid = {}) {
  const need = new Set(); for (const s of Object.values(membership)) for (const t of s) need.add(t);
  need.add('SPY');
  const px = {}, missing = [];
  for (const t of need) {
    const f = (pmap[t] || t).replace(/[^A-Z0-9.\-]/g, '');
    let m = null;
    for (const d of dirs) { const p = path.join(d, f + '.json'); if (fs.existsSync(p)) { const x = JSON.parse(fs.readFileSync(p, 'utf8')); if (Object.keys(x).length) { m = x; break; } } }
    if (m && valid[t]) { const v = valid[t]; m = Object.fromEntries(Object.entries(m).filter(([ym]) => ym >= v.from && ym <= v.to)); if (!Object.keys(m).length) m = null; }
    if (m) px[t] = m; else missing.push(t);
  }
  return { px, missing };
}
// share of member-months that have a price at month end
export function coverage(membership, px) {
  let tot = 0, have = 0; const byYear = {};
  for (const [ym, s] of Object.entries(membership)) for (const t of s) {
    tot++; const ok = px[t] && px[t][ym] > 0; if (ok) have++;
    const y = ym.slice(0, 4); byYear[y] = byYear[y] || [0, 0]; byYear[y][0]++; if (ok) byYear[y][1]++;
  }
  return { share: have / tot, byYear: Object.fromEntries(Object.entries(byYear).map(([y, [a, b]]) => [y, Math.round(b / a * 1000) / 1000])) };
}
// tie-break: hash of ticker and month, so equal signals are ordered the same way every run, unrelated to size
export const tieKey = (t, ym) => crypto.createHash('sha1').update(t + '|' + ym).digest().readUInt32BE(0);
export const inPeriod = (ym, p) => ym >= p.from && ym <= p.to;
