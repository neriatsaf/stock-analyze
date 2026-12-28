// Diagnostic only, on a work branch: customer financing receivables reported in each company's latest 10-K balance sheet.
// For every company in data/edgar whose industry code is not financial: concepts that look like loans or leases to customers or dealers,
// with the value at the latest fiscal year end. Writes data/inspect/finrec-diag.json. Usage: SEC_UA=... node scripts/finrecdiag.mjs
import fs from 'node:fs';
const UA = process.env.SEC_UA || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function get(url) { const w = last + 250 - Date.now(); if (w > 0) await sleep(w); last = Date.now();
  for (let i = 0; i < 3; i++) { try { const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); if (r.ok) return r.json(); if (r.status === 404) return null; } catch (e) {} await sleep(2000 * (i + 1)); } return null; }
const RE = /(Financ\w*Receivable|Receivable\w*Financ|LoansAndLeasesReceivable|NotesAndLoansReceivable|SalesTypeAndDirectFinancingLease|NetInvestmentInLease|DirectFinancingLease|LeaseReceivable|RetailNotes|WholesaleReceivable|DealerReceivable|CustomerFinanc)/i;
const finSic = s => typeof s === 'number' && ((s >= 6000 && s <= 6499) || s === 6798);
const files = fs.readdirSync('data/edgar').filter(f => f.endsWith('.json') && f !== 'index.json');
const out = {};
for (const f of files) {
  const e = JSON.parse(fs.readFileSync(`data/edgar/${f}`, 'utf8')); if (!e.cik || finSic(e.sic)) continue;
  const ys = (e.years || []).filter(y => y && y.end).sort((a, b) => a.end < b.end ? -1 : 1); const end = ys.length ? ys[ys.length - 1].end : null; if (!end) continue;
  const j = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(e.cik).padStart(10, '0')}.json`); if (!j) continue;
  const rows = [];
  for (const [tax, cs] of Object.entries(j.facts || {})) { if (tax === 'dei') continue;
    for (const [name, fc] of Object.entries(cs)) { if (!RE.test(name) || /Payable|Proceeds|Payments|Increase|Decrease|Allowance(For)?CreditLoss(Expense|Writeoff)|Writeoff|Recover|Interest(Income|Receivable)|Revenue|Income/.test(name)) continue;
      const us = (fc.units || {}).USD; if (!us) continue;
      let best = null; for (const u of us) { if (!/^10-K/.test(u.form || '') || u.start || u.end !== end) continue; if (!best || u.filed > best.filed) best = u; }
      if (best && Math.abs(best.val) >= 1e6) rows.push({ tax, name, v: Math.round(best.val / 1e5) / 10, label: (fc.label || '').slice(0, 100) });
    } }
  if (rows.length) { out[f.slice(0, -5)] = { sic: e.sic, end, rows }; console.log(f.slice(0, -5), rows.length); }
}
fs.mkdirSync('data/inspect', { recursive: true });
fs.writeFileSync('data/inspect/finrec-diag.json', JSON.stringify({ upd: new Date().toISOString(), out }, null, 0));
