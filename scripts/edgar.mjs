// מושך דוחות שנתיים מהמאגר החינמי של רשות ניירות הערך האמריקאית (SEC EDGAR) ושומר קובץ קטן לכל מניה ב־data/edgar.
// רץ ב־GitHub Actions, כי הדפדפן לא יכול לפנות למאגר ישירות. שימוש:
//   node scripts/edgar.mjs                 מעדכן עד MAX מניות שהקובץ שלהן ישן משבוע (מהגדולות לקטנות)
//   node scripts/edgar.mjs AAPL MSFT NVDA  מעדכן את המניות האלה עכשיו
import fs from 'node:fs';
import path from 'node:path';

// המאגר מבקש בכל בקשה שם ודרך ליצור קשר. הערך נשמר כסוד בהגדרות המאגר בגיטהאב (SEC_UA), למשל: "Stock Analyze yourname@example.com"
const UA = process.env.SEC_UA || '';
const OUT = 'data/edgar', PIT = 'data/edgar-pit', TOP = Number(process.env.TOP || 1000), MAX = Math.min(1000, Number(process.env.MAX) || 150), STALE = 7 * 864e5;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function get(url) {
  // עד כ־5 בקשות בשנייה, מתחת לגבול של המאגר (10)
  const w = last + 220 - Date.now(); if (w > 0) await sleep(w); last = Date.now();
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    console.log('status', r.status, url, (await r.text()).slice(0, 200).replace(/\s+/g, ' '));
    await sleep(2000 * (i + 1));
  }
  throw new Error('failed ' + url);
}
// מושגים בדוחות, לפי סדר עדיפות
const C = {
  rev: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'RevenuesNetOfInterestExpense'],
  ni: ['NetIncomeLoss', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic'],
  ocf: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsForCapitalImprovements', 'PaymentsToAcquireRealEstate'],
  sbc: ['ShareBasedCompensation', 'AllocatedShareBasedCompensationExpense'],
  dna: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'Depreciation'],
  opInc: ['OperatingIncomeLoss'],
  intExp: ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt', 'InterestAndDebtExpense'],
  eq: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  // חוב: עוד מושגים שחברות משתמשות בהם (למשל אגרות חוב ושטרי חוב), כדי שחוב לא ייחשב אפס רק כי דווח במושג אחר
  ltd: ['LongTermDebt', 'LongTermDebtAndCapitalLeaseObligations', 'DebtLongtermAndShorttermCombinedAmount', 'DebtAndCapitalLeaseObligations'],
  ltdNc: ['LongTermDebtNoncurrent', 'LongTermNotesPayable', 'SeniorLongTermNotes', 'SeniorNotes', 'UnsecuredLongTermDebt', 'OtherLongTermDebtNoncurrent', 'ConvertibleNotesPayable', 'LongTermDebtAndCapitalLeaseObligationsNoncurrent'],
  ltdCur: ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent', 'DebtCurrent', 'NotesPayableCurrent', 'LongTermNotesPayableCurrent'],
  std: ['ShortTermBorrowings', 'CommercialPaper', 'OtherShortTermBorrowings', 'LinesOfCreditCurrent'],
  cash: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents', 'Cash'],
  sti: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'],
  curA: ['AssetsCurrent'], curL: ['LiabilitiesCurrent'],
  // רווח גולמי וסך נכסים, לבדיקה של רווח גולמי ביחס לנכסים
  gp: ['GrossProfit'], cogs: ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsSold'], assets: ['Assets'],
  sh: ['WeightedAverageNumberOfDilutedSharesOutstanding'],
  eps: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted']
};
const FLOW = new Set(['rev', 'ni', 'ocf', 'capex', 'sbc', 'dna', 'opInc', 'intExp', 'sh', 'eps', 'gp', 'cogs']);
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
// ערך שנתי לכל תאריך סוף שנה: מדוח שנתי, משך של כשנה, הדיווח המאוחר ביותר (כולל תיקונים)
// pit: גם הערך הראשון שדווח לכל תאריך ותאריך ההגשה שלו, לבדיקה לאחור בלי תיקונים מאוחרים.
// big: לוקחים את המושג עם הערך הגדול ביותר ולא את הראשון ברשימה (להכנסות, כשחברה מדווחת גם מושג חלקי)
function series(facts, names, flow, pit, big) {
  // כמה מושגים לאותו נתון: לכל תאריך לוקחים את הראשון ברשימה שיש לו ערך (חברות מחליפות מושגים לאורך השנים)
  const merged = {};
  for (const n of names) {
    const f = facts['us-gaap'] && facts['us-gaap'][n]; if (!f) continue;
    const units = f.units.USD || f.units['USD/shares'] || f.units.shares; if (!units) continue;
    const by = {}, first = {};
    for (const u of units) {
      if (!/^10-K/.test(u.form || '') || u.fp !== 'FY') continue;
      if (flow && (!u.start || days(u.start, u.end) < 330 || days(u.start, u.end) > 400)) continue;
      const k = u.end; if (!by[k] || u.filed > by[k].filed) by[k] = u;
      if (!first[k] || u.filed < first[k].filed) first[k] = u;
    }
    for (const [k, u] of Object.entries(by)) {
      const v = pit ? { val: first[k].val, filed: first[k].filed } : u.val, cur = merged[k];
      if (cur == null) merged[k] = v;
      else if (big && (pit ? v.val > cur.val : v > cur)) merged[k] = v;
    }
  }
  return merged;
}
// הדוחות כפי שהוגשו לראשונה, לכל שנה, עם תאריך ההגשה (לבדיקה לאחור). נשמר בקובץ נפרד כדי שהאתר לא יטען אותו
function compactPit(t, j, ends) {
  const facts = j.facts || {}, s = {};
  for (const [k, names] of Object.entries(C)) s[k] = series(facts, names, FLOW.has(k), true, k === 'rev');
  const near = (ser, e) => { if (ser[e] != null) return ser[e]; for (const [k, v] of Object.entries(ser)) if (Math.abs(days(k, e)) <= 10) return v; return null; };
  return ends.map(e => {
    const r = { end: e }; let filed = null;
    for (const k of Object.keys(C)) { const v = near(s[k], e); if (v == null) continue; r[k] = k === 'eps' ? v.val : k === 'sh' ? Math.round(v.val) : Math.round(v.val / 1e5) / 10; if (k === 'ni' || k === 'rev') filed = filed == null || v.filed < filed ? v.filed : filed; }
    if (filed) r.filed = filed;
    return r;
  });
}
function compact(t, cik, j) {
  const facts = j.facts || {}, s = {};
  for (const [k, names] of Object.entries(C)) s[k] = series(facts, names, FLOW.has(k), false, k === 'rev');
  // סופי שנים: לפי ההכנסות או הרווח
  const ends = [...new Set([...Object.keys(s.ni), ...Object.keys(s.rev)])].sort().slice(-16);
  // תאריכי סוף שנה של המאזן לא תמיד זהים ביום, אז מחפשים ערך קרוב (עד 10 ימים)
  const near = (ser, e) => { if (ser[e] != null) return ser[e]; for (const [k, v] of Object.entries(ser)) if (Math.abs(days(k, e)) <= 10) return v; return null; };
  const years = ends.map(e => {
    const r = { end: e };
    for (const k of Object.keys(C)) { const v = near(s[k], e); if (v != null) r[k] = k === 'eps' ? v : k === 'sh' ? Math.round(v) : Math.round(v / 1e5) / 10; }
    return r;
  });
  // שווי הציבור (public float) מהעמוד הראשון של הדוח השנתי: שווי השוק של המניות שאינן בידי בעלי עניין, בתאריך מסוים
  const fl = ((facts.dei || {}).EntityPublicFloat || { units: {} }).units.USD || [];
  const float = fl.filter(u => /^10-K/.test(u.form || '')).map(u => ({ d: u.end, v: Math.round(u.val / 1e5) / 10 }))
    .sort((a, b) => a.d < b.d ? -1 : 1).filter((u, i, a) => !i || u.d !== a[i - 1].d).slice(-16);
  return { t, cik, name: j.entityName || '', upd: new Date().toISOString().slice(0, 10), unit: 'USD millions, shares in units, eps in USD', src: 'SEC EDGAR companyfacts', years, float, _pit: compactPit(t, j, ends) };
}
async function main() {
  if (!UA) { console.error('Missing SEC_UA: add a repository secret named SEC_UA with a name and email, for example "Neria name@example.com" (Settings, Secrets and variables, Actions).'); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(PIT, { recursive: true });
  const map = await get('https://www.sec.gov/files/company_tickers.json');
  const list = Object.values(map).map(x => ({ t: String(x.ticker).toUpperCase().replace(/-/g, '.'), cik: String(x.cik_str).padStart(10, '0') }));
  const byT = Object.fromEntries(list.map(x => [x.t, x]));
  const extra = fs.existsSync('data/edgar-extra.txt') ? fs.readFileSync('data/edgar-extra.txt', 'utf8').split(/\s+/).map(s => s.trim().toUpperCase()).filter(s => /^[A-Z.]{1,6}$/.test(s)) : [];
  let want = [...process.argv.slice(2), ...String(process.env.TICKERS || '').split(/[\s,]+/)].map(s => s.trim().toUpperCase()).filter(s => /^[A-Z.]{1,6}$/.test(s));
  if (!want.length) {
    const seen = new Set(), all = [];
    for (const x of [...extra.map(t => byT[t]).filter(Boolean), ...list.slice(0, TOP)]) if (!seen.has(x.t)) { seen.add(x.t); all.push(x.t); }
    const age = t => { try { return Date.now() - fs.statSync(path.join(OUT, t + '.json')).mtimeMs; } catch { return Infinity; } };
    const ageOf = t => { try { return Date.now() - Date.parse(JSON.parse(fs.readFileSync(path.join(OUT, t + '.json'), 'utf8')).upd); } catch { return Infinity; } };
    want = all.filter(t => process.env.FORCE || ageOf(t) > STALE || !fs.existsSync(path.join(PIT, t + '.json'))).slice(0, MAX);
  }
  let ok = 0, miss = [];
  for (const t of want) {
    const x = byT[t]; if (!x) { miss.push(t); continue; }
    try {
      const j = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${x.cik}.json`);
      if (!j) { miss.push(t); continue; }
      const c = compact(t, x.cik, j);
      if (!c.years.length) { miss.push(t); continue; }
      const pit = c._pit; delete c._pit;
      fs.writeFileSync(path.join(OUT, t + '.json'), JSON.stringify(c));
      fs.writeFileSync(path.join(PIT, t + '.json'), JSON.stringify({ t, upd: c.upd, unit: c.unit, note: 'each value as first filed in a 10-K; filed = first filing date of revenue or net income', years: pit, float: c.float }));
      ok++;
    } catch (e) { console.log('error', t, e.message); miss.push(t); }
  }
  const have = fs.readdirSync(OUT).filter(f => /^[A-Z.]+\.json$/.test(f) && f !== 'index.json').map(f => f.replace(/\.json$/, '')).sort();
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ upd: new Date().toISOString(), count: have.length, tickers: have }));
  console.log(`updated ${ok}, missing ${miss.length}${miss.length ? ': ' + miss.slice(0, 30).join(' ') : ''}, total ${have.length}`);
}
export { compact };
if (!process.env.EDGAR_NO_RUN) main().catch(e => { console.error(e); process.exit(1); });
