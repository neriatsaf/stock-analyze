// One historical test of the fixed top-stocks formula (preregistration-top-v1.md). Writes summaries only, no prices.
import fs from 'node:fs';
import path from 'node:path';
import { loadMembership, loadPriceMap, loadPriceValid, loadPrices } from './pit.mjs';
import { asOf, rules, measures, score, oneClass } from './top-lib.mjs';
const J = 'data/backtest/jan', DIRS = (process.env.BT_PRICES || '.cache/prices,.cache/prices-pit').split(',');
const PMAP = `${J}/tiingo-map.json`, COST = 0.001;
const has = x => typeof x === 'number' && isFinite(x), pos = x => has(x) && x > 0;
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null, r4 = x => has(x) ? Math.round(x * 1e4) / 1e4 : null;
const members = loadMembership(`${J}/sp500-monthly-2014-2026.json`), pmap = loadPriceMap(PMAP);
const { px } = loadPrices(DIRS, members, pmap, loadPriceValid(PMAP)); if (!px.SPY) throw new Error('no SPY');
const M = Object.keys(px.SPY).sort().filter(m => m <= '2026-11');
const add = (ym, n) => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const eom = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10);
const flM = d => Number(d.slice(8, 10)) <= 10 ? add(d.slice(0, 7), -1) : d.slice(0, 7);
const cache = {};
const load = t => { if (t in cache) return cache[t]; let c = null; for (const tk of [t, pmap[t]].filter(Boolean)) for (const d of ['data/edgar-pit', 'data/edgar']) { const f = path.join(d, tk + '.json'); if (!c && fs.existsSync(f)) { c = JSON.parse(fs.readFileSync(f, 'utf8')); if (!Array.isArray(c.years)) c = null; } } if (c) { const f = path.join('data/filings', c.t + '.json'); c._fm = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).years || {} : null; } return cache[t] = c; };
// return over month t -> t+1; a series that ended: exit at the last price (0 for the month)
const last = {}; for (const t in px) last[t] = Object.keys(px[t]).sort().pop();
const ret = (t, m) => { const a = px[t][m], b = px[t][add(m, 1)]; return pos(a) && pos(b) ? b / a - 1 : pos(a) && last[t] === m ? 0 : null; };

const form = [];
for (let m = '2015-01'; m <= '2026-10'; m = add(m, 1)) {
  const D = eom(m), p1 = add(m, -1), p12 = add(m, -12), xs = []; let mem = 0, priced = 0;
  for (const t of members[m] || []) {
    mem++; const p = px[t]; if (!p || !pos(p[m]) || !pos(p[p1])) continue; priced++;
    const c = load(t); if (!c || !c.sic) continue;
    const a = asOf(c, D); if (a.years.length < 4) continue;
    const f = a.float[a.float.length - 1], pf = f && p[flM(f.d)]; if (!pos(pf) || !pos(p[p12])) continue;
    const x = measures({ t, sic: c.sic, a, mcap: f.v * p[p1] / pf, mom: p[p1] / p[p12] - 1, rules: rules(a, c._fm, D) }); if (x) xs.push(x);
  }
  const all = oneClass(score(xs)), ok = all.filter(x => x.ok), k = Math.max(1, Math.round(ok.length / 5));
  const by = f => oneClass([...ok].sort((a, b) => f(b) - f(a) || (a.t < b.t ? -1 : 1))).slice(0, k).map(x => x.t);
  form.push({ m, mem, priced, n: all.length, ok: ok.length, all: all.map(x => x.t), top10: ok.slice(0, 10).map(x => x.t), top5: ok.slice(0, k).map(x => x.t), bot5: ok.slice(-k).map(x => x.t), elig: ok.map(x => x.t), V: by(x => x.V), Q: by(x => x.Q), M: by(x => x.M) });
}
const port = (key, cost) => { let prev = null; return form.map(f => { const l = f[key], r = l.map(t => ret(t, f.m)).filter(has); const s = new Set(prev || []), to = prev ? 1 - l.filter(t => s.has(t)).length / l.length : 0.5; prev = l; return r.length ? { m: add(f.m, 1), r: mean(r) - (cost ? 2 * to * COST : 0), to } : null; }).filter(Boolean); };
const hold12 = key => form.map((_, i) => { if (i < 11) return null; const rs = []; for (let k = i - 11; k <= i; k++) { const r = form[k][key].map(t => ret(t, form[i].m)).filter(has); if (r.length) rs.push(mean(r)); } return { m: add(form[i].m, 1), r: mean(rs) - 2 * COST / 12, to: 1 / 12 }; }).filter(Boolean);
const spy = form.map(f => ({ m: add(f.m, 1), r: ret('SPY', f.m) })), A = port('all', false);
function nw(v, L = 3) { const n = v.length, m = mean(v), e = v.map(x => x - m); let s = e.reduce((q, x) => q + x * x, 0) / n; for (let j = 1; j <= L; j++) s += 2 * (1 - j / (L + 1)) * e.slice(j).reduce((q, x, i) => q + x * e[i], 0) / n; return { m, se: Math.sqrt(s / n), t: m / Math.sqrt(s / n) }; }
const ncdf = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
const grow = v => v.reduce((p, x) => p * (1 + x), 1), dd = v => { let c = 1, k = 1, d = 0; for (const x of v) { c *= 1 + x; k = Math.max(k, c); d = Math.min(d, c / k - 1); } return d; };
function cmp(P, B) {
  const b = Object.fromEntries(B.map(x => [x.m, x.r])), w = P.filter(x => has(b[x.m])), g = w.map(x => x.r - b[x.m]), s = nw(g), yr = {};
  for (const x of w) { const y = x.m.slice(0, 4); (yr[y] = yr[y] || [[], []])[0].push(x.r); yr[y][1].push(b[x.m]); }
  const per = (a, z) => { const v = w.filter(x => x.m >= a && x.m <= z).map(x => x.r - b[x.m]); return r4(mean(v) * 12); };
  const n = w.length, ann = v => Math.pow(grow(v), 12 / n) - 1, by = Object.fromEntries(Object.entries(yr).map(([y, [p, q]]) => [y, [r4(grow(p) - 1), r4(grow(q) - 1)]]));
  return { months: n, gapYear: r4(s.m * 12), t: r4(s.t), p: r4(2 * (1 - ncdf(Math.abs(s.t)))), detectable80: r4(2.8 * s.se * 12), y2015_2020: per('2015-01', '2020-12'), y2021_2026: per('2021-01', '2026-12'), annual: r4(ann(w.map(x => x.r))), annualBase: r4(ann(w.map(x => b[x.m]))), maxFall: r4(dd(w.map(x => x.r))), maxFallBase: r4(dd(w.map(x => b[x.m]))), turnoverYear: r4(mean(w.map(x => x.to)) * 12), yearsAhead: Object.values(by).filter(([p, q]) => p > q).length, years: Object.keys(by).length, byYear: by };
}
const T5 = port('top5', true), T10 = port('top10', true), prim = cmp(T5, A);
const sg = Math.sign(prim.gapYear);
const res = { upd: new Date().toISOString(), prereg: 'preregistration-top-v1.md', primary: { name: 'top fifth of eligible minus all scored', ...prim, pass: prim.p < 0.05 && Math.sign(prim.y2015_2020) === sg && Math.sign(prim.y2021_2026) === sg },
  secondary: { top10_spy: cmp(T10, spy), top10_all: cmp(T10, A), top5_spy: cmp(T5, spy), bottom5_all: cmp(port('bot5', true), A), eligible_all: cmp(port('elig', true), A), all_spy: cmp(A, spy), top10_hold12_spy: cmp(hold12('top10'), spy), top10_hold12_all: cmp(hold12('top10'), A), price_all: cmp(port('V', true), A), quality_all: cmp(port('Q', true), A), trend_all: cmp(port('M', true), A) },
  coverage: Object.fromEntries(form.filter(f => f.m.endsWith('-06')).map(f => [f.m, { members: f.mem, priced: f.priced, scored: f.n, eligible: f.ok, fifth: f.top5.length }])) };
fs.writeFileSync(`${J}/top-test-results.json`, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res.primary), JSON.stringify(res.coverage));
