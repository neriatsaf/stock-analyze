// Pre-registered formulas (fixed before any result is seen; see preregistration-v1.md).
// Inputs are annual values in the same units (USD millions), as first filed.
//
// Altman Z'' (Altman 1995, for non-manufacturers and manufacturers alike; book values only, no market price):
//   Z'' = 6.56*X1 + 3.26*X2 + 6.72*X3 + 1.05*X4
//   X1 = (current assets - current liabilities) / total assets
//   X2 = retained earnings / total assets
//   X3 = operating income (EBIT proxy) / total assets
//   X4 = book equity / total liabilities
//   Zones: Z'' < 1.10 distress, 1.10..2.60 grey, > 2.60 safe. Financials (SIC 6000-6799) are excluded.
//
// Beneish M-score, 8 variables (Beneish 1999), year t vs t-1:
//   DSRI = (rec_t/sales_t) / (rec_t-1/sales_t-1)
//   GMI  = gm_t-1 / gm_t, gm = (sales - cogs)/sales
//   AQI  = (1 - (ca_t + ppe_t)/ta_t) / (1 - (ca_t-1 + ppe_t-1)/ta_t-1)
//   SGI  = sales_t / sales_t-1
//   DEPI = (dep_t-1/(dep_t-1 + ppe_t-1)) / (dep_t/(dep_t + ppe_t))
//   SGAI = (sga_t/sales_t) / (sga_t-1/sales_t-1)
//   LVGI = ((cl_t + ltd_t)/ta_t) / ((cl_t-1 + ltd_t-1)/ta_t-1)
//   TATA = (ni_t - ocf_t) / ta_t
//   M = -4.84 + 0.920*DSRI + 0.528*GMI + 0.404*AQI + 0.892*SGI + 0.115*DEPI - 0.172*SGAI + 4.679*TATA - 0.327*LVGI
//   Flag: M > -1.78. Needs every input in both years; otherwise null (no partial scores). Financials excluded.
const has = x => typeof x === 'number' && isFinite(x);
const pos = x => has(x) && x > 0;
export const isFinancial = sic => has(sic) && sic >= 6000 && sic <= 6799;

export function altmanZpp(y, sic) {
  if (isFinancial(sic)) return null;
  const ta = y.assets, tl = has(y.liab) ? y.liab : (pos(y.assets) && has(y.eq) ? y.assets - y.eq : null);
  if (!pos(ta) || !has(y.curA) || !has(y.curL) || !has(y.re) || !has(y.opInc) || !has(y.eq) || !pos(tl)) return null;
  const z = 6.56 * (y.curA - y.curL) / ta + 3.26 * y.re / ta + 6.72 * y.opInc / ta + 1.05 * y.eq / tl;
  return { z, zone: z < 1.1 ? 'distress' : z > 2.6 ? 'safe' : 'grey' };
}

export function beneishM(t, p, sic) {
  if (isFinancial(sic) || !t || !p) return null;
  const need = ['rev', 'cogs', 'rec', 'curA', 'ppe', 'assets', 'dna', 'sga', 'curL', 'ni', 'ocf'];
  for (const k of need) if (!has(t[k]) || !has(p[k])) return null;
  const ltd = y => has(y.ltdNc) ? y.ltdNc : has(y.ltd) ? y.ltd : null;
  if (!has(ltd(t)) || !has(ltd(p))) return null;
  if (!pos(t.rev) || !pos(p.rev) || !pos(t.assets) || !pos(p.assets)) return null;
  const gm = y => (y.rev - y.cogs) / y.rev;
  const r = (a, b) => (has(a) && has(b) && b !== 0 ? a / b : null);
  const DSRI = r(t.rec / t.rev, p.rec / p.rev), GMI = r(gm(p), gm(t)), AQI = r(1 - (t.curA + t.ppe) / t.assets, 1 - (p.curA + p.ppe) / p.assets),
    SGI = t.rev / p.rev, DEPI = r(p.dna / (p.dna + p.ppe), t.dna / (t.dna + t.ppe)), SGAI = r(t.sga / t.rev, p.sga / p.rev),
    LVGI = r((t.curL + ltd(t)) / t.assets, (p.curL + ltd(p)) / p.assets), TATA = (t.ni - t.ocf) / t.assets;
  if (![DSRI, GMI, AQI, SGI, DEPI, SGAI, LVGI, TATA].every(has)) return null;
  const m = -4.84 + 0.920 * DSRI + 0.528 * GMI + 0.404 * AQI + 0.892 * SGI + 0.115 * DEPI - 0.172 * SGAI + 4.679 * TATA - 0.327 * LVGI;
  return { m, flag: m > -1.78 };
}
