// בדיקה בלבד, בענף עבודה: הסעיפים המתויגים הדרושים לכל החברות, בקובץ דחוס אחד
import fs from 'node:fs'; import zlib from 'node:zlib';
const UA = process.env.SEC_UA, sleep = ms => new Promise(r => setTimeout(r, ms));
const src = fs.readFileSync('scripts/edgar.mjs', 'utf8') + fs.readFileSync('scripts/oneoff.mjs', 'utf8'), known = new Set(src.match(/'[A-Z][A-Za-z0-9]{3,}'/g).map(x => x.slice(1, -1)));
const EX = /AvailableToCommon|LimitedPartner|CommonUnit|PerOutstandingLimited|PreferredStockDividends|PreferredUnit|DividendsPreferred|InducedConversion|PlanRecognizedNetGainLossDueToSettlement|Deconsolidat|GainLoss.*(Sale|Dispos)|GainsLossesOnExtinguish|PaymentsToAcquire(Prop|Prod|Other)|DiscontinuedOperation.*(GainLoss|IncomeLoss)|IncomeTaxExpenseBenefit$|LongTermDebt|DebtCurrent|NotesPayable/;
const out = {}; let n = 0;
for (const f of fs.readdirSync('data/edgar').filter(f => /^[A-Z.]+\.json$/.test(f))) {
  const t = f.slice(0, -5), c = JSON.parse(fs.readFileSync('data/edgar/' + f)), t0 = Date.now(); let j = null;
  for (let i = 0; i < 3 && !j; i++) { const r = await fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${c.cik}.json`, { headers: { 'User-Agent': UA } }).catch(() => null); if (r && r.ok) j = await r.json(); else await sleep(1500); }
  if (!j) { console.log('none', t); continue; }
  const o = {}; for (const [k, v] of Object.entries((j.facts || {})['us-gaap'] || {})) { if (!known.has(k) && !EX.test(k)) continue; for (const [u, rows] of Object.entries(v.units)) { const r = rows.filter(x => /^10-[KQ]/.test(x.form || '') && x.end >= '2022-06-01').map(x => [x.start || 0, x.end, x.val, x.form, x.filed, x.accn, x.fp]); if (r.length) (o[k] ||= {})[u] = r; } }
  out[t] = o; n++; await sleep(Math.max(0, 130 - (Date.now() - t0)));
}
const z = zlib.brotliCompressSync(JSON.stringify(out), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } });
fs.mkdirSync('dump', { recursive: true }); for (let i = 0, k = 0; i < z.length; i += 4e7, k++) fs.writeFileSync(`dump/f${k}`, z.subarray(i, i + 4e7)); console.log(n, z.length);
