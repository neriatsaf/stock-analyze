// בדיקה של מושגים בדוחות השנתיים (10-K) לרשימת מניות: לכל מניה, כל המושגים שקשורים לחוב, הכנסות, ריבית ותגמול במניות,
// עם הערכים של שש השנים האחרונות. כולל מושגים פרטיים של החברה. לבדיקה של סימונים מול הדוח עצמו, לא לאתר.
// שימוש: TICKERS="CPT GM" SEC_UA=... node scripts/inspect.mjs   כותב ל־data/inspect/<T>.json
import fs from 'node:fs';
const UA = process.env.SEC_UA || '';
const want = String(process.env.TICKERS || '').split(/[\s,]+/).map(s => s.trim().toUpperCase()).filter(s => /^[A-Z.]{1,6}$/.test(s));
const RE = /^(NetIncomeLoss|ProfitLoss|NetIncomeLossAttributableToNoncontrollingInterest|NetIncomeLossAvailableToCommonStockholdersBasic|NetIncomeLossAvailableToCommonStockholdersDiluted|PreferredStockDividendsAndOtherAdjustments|EarningsPerShareDiluted|EarningsPerShareBasic|WeightedAverageNumberOfDilutedSharesOutstanding|CashAndCashEquivalentsAtCarryingValue|ShortTermInvestments)$|Debt|Borrow|NotesPayable|Notes|LineOfCredit|Loan|Revenue|Sales|InterestExpense|InterestIncome|InterestAndDividend|NoninterestIncome|LeaseIncome|RentalIncome|ShareBasedCompensation|Leas.*Liabilit|FinanceLease|Securitization|Commercial/;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url) { for (let i = 0; i < 3; i++) { const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); if (r.ok) return r.json(); if (r.status === 404) return null; await sleep(1500 * (i + 1)); } throw new Error('failed ' + url); }
const map = await get('https://www.sec.gov/files/company_tickers.json');
const cikOf = {}; for (const v of Object.values(map || {})) cikOf[String(v.ticker).toUpperCase().replace('-', '.')] = String(v.cik_str).padStart(10, '0');
fs.mkdirSync('data/inspect', { recursive: true });
for (const t of want) {
  const cik = cikOf[t]; if (!cik) { console.log('no cik', t); continue; }
  await sleep(250);
  const j = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`); if (!j) { console.log('no facts', t); continue; }
  const ends = new Set(), rows = [];
  for (const [tax, cs] of Object.entries(j.facts || {})) { if (tax === 'dei') continue;
    for (const [name, f] of Object.entries(cs)) { if (!RE.test(name)) continue;
      for (const [unit, us] of Object.entries(f.units || {})) { if (!/^(USD|USD\/shares|shares)$/.test(unit)) continue;
        const by = {};
        for (const u of us) { if (!/^10-K/.test(u.form || '') || u.fp !== 'FY') continue; if (u.start && ((Date.parse(u.end) - Date.parse(u.start)) / 864e5 < 330)) continue; if (!by[u.end] || u.filed > by[u.end].filed) by[u.end] = u; }
        const ks = Object.keys(by).sort().slice(-(+process.env.YEARS || 6)); if (!ks.length) continue; ks.forEach(k => ends.add(k));
        rows.push({ tax, name, unit, v: Object.fromEntries(ks.map(k => [k, unit === 'USD/shares' ? by[k].val : Math.round(by[k].val / 1e5) / 10])), filed: by[ks[ks.length - 1]].filed, form: by[ks[ks.length - 1]].form }); } } }
  const last = [...ends].sort().pop();
  rows.sort((a, b) => (b.v[last] != null) - (a.v[last] != null) || a.name.localeCompare(b.name));
  fs.writeFileSync(`data/inspect/${t}.json`, JSON.stringify({ t, cik, name: j.entityName, upd: new Date().toISOString().slice(0, 10), unit: 'USD millions, 10-K annual values', rows: rows.slice(0, 250) }, null, 0));
  console.log(t, rows.length);
}
