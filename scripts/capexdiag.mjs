// בדיקה של מושגי הוצאות השקעה בדוחות השנתיים (10-K), לחברות שבמאגר אין להן הוצאות השקעה בשנה האחרונה.
// לכל מניה: כל המושג שהשם שלו נראה כמו תשלום על רכוש קבוע, ציוד, תוכנה או נכסים יצרניים, עם הערכים של 4 השנים האחרונות.
// לבדיקה בלבד, בענף עבודה. כותב ל־data/inspect/capex-diag.json. שימוש: SEC_UA=... node scripts/capexdiag.mjs TICKERS...
import fs from 'node:fs';
const UA = process.env.SEC_UA || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function get(url) { const w = last + 250 - Date.now(); if (w > 0) await sleep(w); last = Date.now();
  for (let i = 0; i < 3; i++) { const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); if (r.ok) return r.json(); if (r.status === 404) return null; await sleep(2000 * (i + 1)); } return null; }
const RE = /^Payments(To|For)(Acquire|Purchase|Construct|Develop)?.*(PropertyPlant|Equipment|ProductiveAssets|CapitalImprovements|CapitalExpenditure|FixedAssets|Software|OilAndGas|RealEstate|Facilities|Infrastructure|UtilityPlant|PublicUtilities)|CapitalExpenditure|PropertyPlantAndEquipmentAdditions|AdditionsToPropertyPlant/i;
const map = await get('https://www.sec.gov/files/company_tickers.json');
const cikOf = {}; for (const v of Object.values(map || {})) cikOf[String(v.ticker).toUpperCase().replace(/-/g, '.')] = String(v.cik_str).padStart(10, '0');
const want = process.argv.slice(2).map(s => s.toUpperCase()), out = {};
for (const t of want) {
  const cik = cikOf[t]; if (!cik) { out[t] = { why: 'no cik' }; continue; }
  const j = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`); if (!j) { out[t] = { why: 'no facts' }; continue; }
  const rows = [];
  for (const [tax, cs] of Object.entries(j.facts || {})) { if (tax === 'dei') continue;
    for (const [name, f] of Object.entries(cs)) { if (!RE.test(name)) continue;
      for (const [unit, us] of Object.entries(f.units || {})) { if (unit !== 'USD') continue;
        const by = {};
        for (const u of us) { if (!/^10-K/.test(u.form || '') || u.fp !== 'FY') continue; if (!u.start || (Date.parse(u.end) - Date.parse(u.start)) / 864e5 < 330) continue; if (!by[u.end] || u.filed > by[u.end].filed) by[u.end] = u; }
        const ks = Object.keys(by).sort().slice(-4); if (!ks.length) continue;
        rows.push({ tax, name, v: Object.fromEntries(ks.map(k => [k, Math.round(by[k].val / 1e5) / 10])), label: (f.label || '').slice(0, 120) });
      } } }
  out[t] = { cik, name: j.entityName, rows };
  console.log(t, rows.length);
}
fs.mkdirSync('data/inspect', { recursive: true });
fs.writeFileSync('data/inspect/capex-diag.json', JSON.stringify({ upd: new Date().toISOString(), out }, null, 0));
