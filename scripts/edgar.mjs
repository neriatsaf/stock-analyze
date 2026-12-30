// מושך דוחות שנתיים מהמאגר החינמי של רשות ניירות הערך האמריקאית (SEC EDGAR) ושומר קובץ קטן לכל מניה ב־data/edgar.
// רץ ב־GitHub Actions, כי הדפדפן לא יכול לפנות למאגר ישירות. שימוש:
//   node scripts/edgar.mjs                 מעדכן עד MAX מניות שהקובץ שלהן ישן משבוע (מהגדולות לקטנות)
//   node scripts/edgar.mjs AAPL MSFT NVDA  מעדכן את המניות האלה עכשיו
import fs from 'node:fs';
import path from 'node:path';
import { applyCf } from './cashflow.mjs';
import { applyDebt, applySti } from './bsapply.mjs';
import { addOneOff, yearBasis } from './oneoff.mjs';

// המאגר מבקש בכל בקשה שם ודרך ליצור קשר. הערך נשמר כסוד בהגדרות המאגר בגיטהאב (SEC_UA), למשל: "Stock Analyze yourname@example.com"
const UA = process.env.SEC_UA || '';
const OUT = 'data/edgar', PIT = 'data/edgar-pit', TOP = Number(process.env.TOP || 1000), MAX = Math.min(1000, Number(process.env.MAX) || 150), STALE = 7 * 864e5, MISS_FILE = 'data/edgar-missing.json', MISS_RETRY = 30 * 864e5;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
// קובץ טקסט מהמאגר (קובץ ה־XBRL של דוח), באותו קצב בקשות
async function getText(url) {
  const w = last + 220 - Date.now(); if (w > 0) await sleep(w); last = Date.now();
  for (let i = 0; i < 3; i++) { const r = await fetch(url, { headers: { 'User-Agent': UA } }); if (r.ok) return r.text(); if (r.status === 404) return null; await sleep(1000 * (i + 1)); }
  return null;
}
// קובץ ה־XBRL של דוח אחד
async function instanceOf(cik, acc) {
  const dir = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc.replace(/-/g, '')}`;
  const idx = await get(dir + '/index.json'); const items = ((idx && idx.directory && idx.directory.item) || []).map(x => x.name);
  const inst = items.find(n => /_htm\.xml$/.test(n)) || items.find(n => /\.xml$/.test(n) && !/^FilingSummary|_(cal|def|lab|pre)\.xml$/.test(n));
  return inst ? getText(dir + '/' + inst) : null;
}
// דוח שנתי שהוגש אבל לא נכנס לנתונים המתויגים של הרשות (companyfacts). כך קרה לדוח של קלורוקס לשנה שהסתיימה ב־30.6.2026:
// הדוח הוגש ב־7.8.2026 עם נתונים מתויגים, אבל אף נתון ממנו לא מופיע שם. כשהדוח השנתי האחרון ברשימת ההגשות חדש
// ביותר מ־15 יום מהשנה האחרונה בנתונים, קוראים את הנתונים של התקופה שלו מקובץ ה־XBRL של הדוח עצמו ומוסיפים אותם
async function missed10K(sub, cik, c) {
  const r = sub && sub.filings && sub.filings.recent; if (!r) return null;
  const i = r.form.findIndex(f => f === '10-K'); if (i < 0 || !r.isXBRL[i]) return null;
  const rep = r.reportDate[i], lastEnd = c && c.years.length ? c.years[c.years.length - 1].end : null;
  if (!rep || (lastEnd && days(lastEnd, rep) <= 15)) return null;
  const xml = await instanceOf(cik, r.accessionNumber[i]); if (!xml) return null;
  const facts = parseInstance(xml, rep, r.filingDate[i], r.accessionNumber[i]);
  return Object.keys(facts).length ? { facts, rep, filed: r.filingDate[i] } : null;
}
// דוח רבעוני שהוגש ולא נכנס ל־companyfacts. בדצמבר 2026 כך היה ב־35 חברות, רובן חברות חשמל ונדל״ן שמגישות דוח אחד לכמה חברות (דיוק: מהרבעון השני),
// אבל גם סיטיגרופ, אקסון ורוס. קוראים את הדוח הרבעוני האחרון מקובץ ה־XBRL שלו, עם אותה תקופה בשנה שעברה (לחישוב 12 החודשים האחרונים)
async function missed10Q(sub, cik, c, facts) {
  const r = sub && sub.filings && sub.filings.recent; if (!r) return null;
  const i = r.form.findIndex(f => f === '10-Q' || f === '10-K'); if (i < 0 || r.form[i] !== '10-Q' || !r.isXBRL[i]) return null;
  const rep = r.reportDate[i], have = reports(facts), last = have.length ? have[have.length - 1][0] : null;
  if (!rep || !c.years.length || rep <= c.years[c.years.length - 1].end || (last && days(last, rep) <= 15)) return null;
  const xml = await instanceOf(cik, r.accessionNumber[i]); if (!xml) return null;
  const f = parseInstance(xml, rep, r.filingDate[i], r.accessionNumber[i], '10-Q');
  return Object.keys(f).length ? { facts: f, rep, filed: r.filingDate[i] } : null;
}
// סעיף רווח של החברה עצמה, רק בפילוח של היחידות הרגילות: [שם הסעיף, הפילוח]
const OWN_TAG = { PAA: ['paa:NetIncomeLossAllocatedToCommonUnitholdersBasic', 'paa:CommonUnitsMember'] };
async function ownTag(sub, cik, tag) {
  const r = sub.filings.recent, out = [], k = r.form.indexOf('10-K'), i = r.form.indexOf('10-Q');
  for (const x of [k, ...(i >= 0 && i < k ? [i] : [])]) { if (x < 0) continue; const xml = await instanceOf(cik, r.accessionNumber[x]); if (xml) out.push(...tagRows(xml, tag, { form: r.form[x], filed: r.filingDate[x], accn: r.accessionNumber[x], fp: r.form[x] === '10-K' ? 'FY' : 'Q' })); }
  return out;
}
function tagRows(xml, [name, member], meta) {
  const ctx = {}, out = {}; for (const m of xml.matchAll(/<(?:xbrli:)?context id="([^"]+)">([\s\S]*?)<\/(?:xbrli:)?context>/g)) { const s = (m[2].match(/startDate>([^<]+)/) || [])[1], e = (m[2].match(/endDate>([^<]+)/) || [])[1], d = [...m[2].matchAll(/dimension="[^"]+">([^<]+)/g)].map(z => z[1].trim()); if (s && e && d.length === 1 && d[0] === member) ctx[m[1]] = [s, e]; }
  for (const m of xml.matchAll(new RegExp(`<${name} contextRef="([^"]+)"[^>]*>(-?[\\d.]+)<`, 'g'))) if (ctx[m[1]]) out[ctx[m[1]].join()] = { start: ctx[m[1]][0], end: ctx[m[1]][1], val: Number(m[2]), ...meta };
  return Object.values(out);
}
// התאריכים של הדוחות האחרונים שחסרים ב־companyfacts, מרשימת ההגשות
function repOf(sub, rep) {
  const r = sub && sub.filings && sub.filings.recent; if (!r) return rep;
  const o = Object.fromEntries((rep || []).map(x => [x[0], x])), from = rep && rep.length ? rep[0][0] : '';
  r.form.forEach((f, i) => { const e = r.reportDate[i], d = r.filingDate[i]; if (/^10-[KQ]$/.test(f) && e && e > from && e <= d && days(e, d) < 200 && !Object.keys(o).some(k => Math.abs(days(k, e)) <= 15)) o[e] = [e, f[3], d]; });
  return Object.values(o).sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-6);
}
// נתוני us-gaap מקובץ XBRL של דוח: רק הקשרים בלי פילוח (כל החברה), שהתקופה שלהם מסתיימת בתאריך הדוח. בדוח רבעוני גם אותה תקופה בשנה שעברה
function parseInstance(xml, rep, filed, accn, form = '10-K') {
  const ctx = {}, unit = {}, out = {};
  for (const m of xml.matchAll(/<(?:xbrli:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?context>/g)) {
    if (/segment|scenario/.test(m[2])) continue;
    const g = t => (m[2].match(new RegExp(`<(?:xbrli:)?${t}>\\s*([0-9-]+)\\s*<`)) || [])[1];
    const end = g('endDate') || g('instant'); if (!end || (Math.abs(days(end, rep)) > 10 && !(form === '10-Q' && g('startDate') && Math.abs(days(end, rep) - 365) <= 12))) continue;
    ctx[m[1]] = { start: g('startDate') || null, end };
  }
  for (const m of xml.matchAll(/<(?:xbrli:)?unit\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?unit>/g)) {
    const ms = [...m[2].matchAll(/<(?:xbrli:)?measure>\s*([^<\s]+)\s*</g)].map(x => x[1].replace(/^.*:/, ''));
    unit[m[1]] = /divide/.test(m[2]) ? ms.join('/') : ms[0];
  }
  for (const m of xml.matchAll(/<us-gaap:([A-Za-z0-9_]+)\b([^>]*?)>([^<]*)<\/us-gaap:\1>/g)) {
    const a = k => (m[2].match(new RegExp(`\\b${k}="([^"]+)"`)) || [])[1];
    const c = ctx[a('contextRef')], u = unit[a('unitRef')], v = Number(m[3].trim());
    if (!c || !u || !isFinite(v) || m[3].trim() === '') continue;
    const row = { val: v, end: c.end, form, fp: form === '10-K' ? 'FY' : 'Q', filed, accn }; if (c.start) row.start = c.start;
    const list = ((out[m[1]] ||= { units: {} }).units[u] ||= []);
    if (!list.some(x => x.end === row.end && x.start === row.start && x.val === row.val)) list.push(row);
  }
  return out;
}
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
  rev: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'RevenuesNetOfInterestExpense', 'RegulatedAndUnregulatedOperatingRevenue', 'OperatingLeaseLeaseIncome'],
  // בבנקים ההכנסות הן הכנסות ריבית נטו ועוד הכנסות שאינן מריבית. האתר מחבר אותן כשמושג ההכנסות חסר או קטן מהן בהרבה
  nii: ['InterestIncomeExpenseNet'], nonii: ['NoninterestIncome'],
  ni: ['NetIncomeLoss', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic'],
  ocf: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsForCapitalImprovements', 'PaymentsToAcquireRealEstate'],
  sbc: ['ShareBasedCompensation', 'AllocatedShareBasedCompensationExpense'],
  dna: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'Depreciation'],
  opInc: ['OperatingIncomeLoss'],
  intExp: ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt', 'InterestAndDebtExpense', 'InterestExpenseOperating', 'InterestExpenseBorrowings'],
  // סימנים שיש חוב גם כשאין סעיף חוב במאזן: גיוס או פירעון חוב בתזרים, וסכום נקוב של חוב בביאורים. לא נכנסים לחוב עצמו
  debtEvF: ['ProceedsFromIssuanceOfLongTermDebt', 'RepaymentsOfLongTermDebt', 'ProceedsFromDebtMaturingInMoreThanThreeMonths', 'RepaymentsOfDebtMaturingInMoreThanThreeMonths', 'ProceedsFromConvertibleDebt', 'RepaymentsOfConvertibleDebt', 'ProceedsFromIssuanceOfSeniorLongTermDebt', 'RepaymentsOfSeniorDebt'],
  debtEvI: ['DebtInstrumentFaceAmount', 'DebtInstrumentCarryingAmount'],
  eq: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  // מניות בכורה: לא שייכות לבעלי המניות הרגילות (חשוב בהון של בנקים)
  pref: ['PreferredStockValue', 'PreferredStockValueOutstanding'],
  // חוב: עוד מושגים שחברות משתמשות בהם (למשל אגרות חוב ושטרי חוב), כדי שחוב לא ייחשב אפס רק כי דווח במושג אחר
  ltd: ['LongTermDebt', 'LongTermDebtAndCapitalLeaseObligations', 'LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities'],
  // סך החוב כשהוא מדווח כסכום אחד שכולל גם חוב קצר. נשמר בנפרד, כי מושג חלקי (למשל LongTermDebt של הלוואה אחת) הסתיר אותו
  debtTot: ['DebtLongtermAndShorttermCombinedAmount', 'DebtAndCapitalLeaseObligations'],
  ltdNc: ['LongTermDebtNoncurrent', 'LongTermNotesPayable', 'SeniorLongTermNotes', 'SeniorNotes', 'UnsecuredLongTermDebt', 'OtherLongTermDebtNoncurrent', 'ConvertibleNotesPayable', 'LongTermDebtAndCapitalLeaseObligationsNoncurrent', 'ConvertibleDebtNoncurrent', 'NotesPayable', 'SecuredDebt', 'ConvertibleLongTermNotesPayable', 'LongTermLoansPayable', 'NotesAndLoansPayable', 'UnsecuredDebt', 'SubordinatedDebt', 'JuniorSubordinatedNotes', 'LineOfCredit'],
  ltdCur: ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent', 'DebtCurrent', 'NotesPayableCurrent', 'LongTermNotesPayableCurrent', 'ConvertibleDebtCurrent', 'ConvertibleNotesPayableCurrent'],
  // טבלת פירעון החוב בביאורים (קרן בלבד, לפי שנים): מאפשרת לזהות חוב מתויג שהוא רק חלק מהחוב. נשמר כסכום אחד (debtMat)
  m1: ['LongTermDebtMaturitiesRepaymentsOfPrincipalInNextTwelveMonths'], m2: ['LongTermDebtMaturitiesRepaymentsOfPrincipalInYearTwo'], m3: ['LongTermDebtMaturitiesRepaymentsOfPrincipalInYearThree'],
  m4: ['LongTermDebtMaturitiesRepaymentsOfPrincipalInYearFour'], m5: ['LongTermDebtMaturitiesRepaymentsOfPrincipalInYearFive'], mA: ['LongTermDebtMaturitiesRepaymentsOfPrincipalAfterYearFive'],
  // מושגים שהם חלק מהחוב ולא סכום כולל (חוב מובטח, לא מובטח, נחות, מסגרת אשראי). נשמרים גם לבד, כדי לדעת מתי החוב הארוך הוא רק חלק כזה
  ltdPart: ['SecuredDebt', 'UnsecuredDebt', 'SubordinatedDebt', 'LineOfCredit'],
  std: ['ShortTermBorrowings', 'CommercialPaper', 'OtherShortTermBorrowings', 'LinesOfCreditCurrent', 'ShortTermBankLoansAndNotesPayable'],
  cash: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents', 'Cash'],
  sti: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'],
  curA: ['AssetsCurrent'], curL: ['LiabilitiesCurrent'],
  // רווח גולמי וסך נכסים, לבדיקה של רווח גולמי ביחס לנכסים
  gp: ['GrossProfit'], cogs: ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsSold'], assets: ['Assets'],
  sh: ['WeightedAverageNumberOfDilutedSharesOutstanding'],
  eps: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted']
};
const FLOW = new Set(['rev', 'ni', 'ocf', 'capex', 'sbc', 'dna', 'opInc', 'intExp', 'sh', 'eps', 'gp', 'cogs', 'nii', 'nonii', 'debtEvF']);
// בחוב, אפס במושג הראשון לא מסתיר ערך חיובי במושג אחר (למשל LongTermDebtNoncurrent=0 ואגרות חוב להמרה במושג משלהן)
const ZERO_NOT_FINAL = new Set(['ltd', 'debtTot', 'ltdNc', 'ltdCur', 'std']);
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
// ערך שנתי לכל תאריך סוף שנה: מדוח שנתי, משך של כשנה, הדיווח המאוחר ביותר (כולל תיקונים)
// pit: גם הערך הראשון שדווח לכל תאריך ותאריך ההגשה שלו, לבדיקה לאחור בלי תיקונים מאוחרים.
// big: לוקחים את המושג עם הערך הגדול ביותר ולא את הראשון ברשימה (להכנסות, כשחברה מדווחת גם מושג חלקי)
function series(facts, names, flow, pit, big, z) {
  // כמה מושגים לאותו נתון: לכל תאריך לוקחים את הראשון ברשימה שיש לו ערך (חברות מחליפות מושגים לאורך השנים)
  // pit: לכל תאריך לוקחים את המושג שהוגש ראשון, ולא את הראשון ברשימה. מושג שאומץ מאוחר מופיע לשנים קודמות רק בעמודות ההשוואה
  // של דוח מאוחר, ולכן לקחת אותו לפי סדר העדיפות מכניס מספר מתוקן מהעתיד. שומרים גם את הערך המתוקן מהדוח הבא (rv),
  // כי בעמודת ההשוואה מספר המניות כבר מתוקן לפיצול אבל לא למיזוג, וזה מה שמזהה פיצול. old: הבחירה הישנה, למדידת הדליפה בלבד
  const merged = {}, cand = {};
  names.forEach((n, pi) => {
    const f = facts['us-gaap'] && facts['us-gaap'][n]; if (!f) return;
    const units = f.units.USD || f.units['USD/shares'] || f.units.shares; if (!units) return;
    const by = {}, all = {};
    for (const u of units) {
      if (!/^10-K/.test(u.form || '') || u.fp !== 'FY') continue;
      if (flow && (!u.start || days(u.start, u.end) < 330 || days(u.start, u.end) > 400)) continue;
      const k = u.end; if (!by[k] || u.filed > by[k].filed) by[k] = u;
      (all[k] ||= []).push(u);
    }
    // טעות תיוג של החברה: בדוח האחרון לשנה ישנה נרשם מספר של שנה אחרת מאותו דוח, ובכל הדוחות הקודמים (שניים לפחות) היה לה אותו מספר אחר.
    // כך בדוח של נוטניקס ל־2026: הרווח של 2026 (1,507) נרשם גם ל־2023, שבה היה הפסד של 255. נשאר המספר מהדוחות הקודמים
    if (!pit) for (const [k, u] of Object.entries(by)) { const pr = all[k].filter(x => x.accn !== u.accn); if (pr.length > 1 && u.val !== 0 && pr.every(x => x.val === pr[0].val) && pr[0].val !== u.val && units.some(x => x.accn === u.accn && x.end !== k && x.val === u.val && (!flow || (x.start && Math.abs(days(x.start, x.end) - days(u.start, u.end)) < 12)))) by[k] = pr[pr.length - 1]; }
    for (const [k, u] of Object.entries(by)) {
      if (!pit) { const cur = merged[k]; if (cur == null || (big && u.val > cur) || (z && cur === 0 && u.val > 0)) merged[k] = u.val; continue; }
      const list = all[k].sort((a, b) => a.filed < b.filed ? -1 : a.filed > b.filed ? 1 : 0);
      (cand[k] ||= []).push({ pi, first: list[0], list });
    }
  });
  if (!pit) return merged;
  for (const [k, cs] of Object.entries(cand)) {
    let best = null, old = null;
    for (const c of cs) {
      if (!best || c.first.filed < best.first.filed || (c.first.filed === best.first.filed && big && c.first.val > best.first.val)) best = c;
      else if (z && best.first.val === 0 && c.first.val > 0 && Math.abs(days(best.first.filed, c.first.filed)) <= 30) best = c;
      if (!old || (big && c.first.val > old.first.val)) old = c;
    }
    // המספר המתוקן לפיצול: מהדוח הבא, רק כשהערך הראשון הוגש בדוח של אותה שנה. כשהוא הוגש לראשונה רק בדוח של השנה שאחריה,
    // ״הדוח הבא״ הוא כבר דוח של שנתיים קדימה, ופיצול שקרה בינתיים נספר גם בשנה הזו וגם בשנה שאחריה (פעמיים)
    const nx = days(k, best.first.filed) <= 200 ? best.list.find(u => days(best.first.filed, u.filed) > 30) : null;
    merged[k] = { val: best.first.val, filed: best.first.filed, rv: nx ? nx.val : null, rf: nx ? nx.filed : null, old: { val: old.first.val, filed: old.first.filed } };
  }
  return merged;
}
// מדידת הדליפה שהבחירה הישנה הייתה גורמת, על כל הקבצים בריצה
const LEAK = { fields: 0, oldLate: 0, oldLateDiff: 0, lateFields: 0, rows: 0 };
// הדוחות כפי שהוגשו לראשונה, לכל שנה, עם תאריך ההגשה (לבדיקה לאחור). נשמר בקובץ נפרד כדי שהאתר לא יטען אותו
// filed: תאריך הדוח של השנה (המוקדם מבין הרווח וההכנסות). fd: תאריך הגשה לנתון שהוגש לראשונה יותר מחודש אחרי הדוח,
// ולמספר המניות והרווח למניה המתוקנים מהדוח הבא (shR, epsR). הבדיקה לאחור משמיטה נתון שהוגש אחרי תאריך הבדיקה
function pitSeries(j) { const facts = j.facts || {}, s = {}; for (const [k, names] of Object.entries(C)) s[k] = series(facts, names, FLOW.has(k), true, k === 'rev', ZERO_NOT_FINAL.has(k)); s.capex = capexAlt(facts, s.capex, true); return s; }
const near = (ser, e) => { if (ser[e] != null) return ser[e]; for (const [k, v] of Object.entries(ser)) if (Math.abs(days(k, e)) <= 10) return v; return null; };
const fmt = (k, v) => k === 'eps' ? v : k === 'sh' ? Math.round(v) : Math.round(v / 1e5) / 10;
function compactPit(t, s, ends) {
  return ends.map(e => {
    const r = { end: e }; let filed = null;
    for (const k of ['ni', 'rev']) { const v = near(s[k], e); if (v) filed = filed == null || v.filed < filed ? v.filed : filed; }
    const fd = {};
    for (const k of Object.keys(C)) {
      // טבלת הפירעון ומושגי החוב החלקיים לא נכנסים לבדיקה לאחור (הם רק לבדיקת החוב באתר)
      if (/^m[1-5A]$|^ltdPart$/.test(k)) continue;
      const v = near(s[k], e); if (v == null) continue;
      r[k] = fmt(k, v.val);
      if (filed && days(filed, v.filed) > 30) { fd[k] = v.filed; LEAK.lateFields++; }
      LEAK.fields++;
      if (filed && days(filed, v.old.filed) > 30 && v.old.filed !== v.filed) { LEAK.oldLate++; if (Math.abs(v.old.val - v.val) > 0.01 * Math.abs(v.val || 1)) LEAK.oldLateDiff++; }
      if ((k === 'sh' || k === 'eps') && v.rv != null) { r[k + 'R'] = fmt(k, v.rv); fd[k + 'R'] = v.rf; }
    }
    if (filed) r.filed = filed;
    if (Object.keys(fd).length) r.fd = fd;
    LEAK.rows++;
    return r;
  });
}
// מיזוג של חברה חדשה עם החברה הקודמת שלה (ראו PREV). שנה = אותו סוף שנה, עד 15 יום הבדל
function mergePrev(cn, co) {
  const same = (a, b) => Math.abs(days(a.end, b.end)) < 15;
  const join = (an, ao) => { const out = an.map(r => { const o = ao.find(x => same(x, r)); return o ? { ...o, ...r } : r; }); for (const o of ao) if (!an.some(r => same(r, o))) out.push(o); return out.sort((a, b) => a.end < b.end ? -1 : 1).slice(-16); };
  const fl = [...(cn.float || [])]; for (const f of co.float || []) if (!fl.some(x => x.d === f.d)) fl.push(f);
  return { ...cn, years: join(cn.years, co.years), float: fl.sort((a, b) => a.d < b.d ? -1 : 1), _pit: join(cn._pit || [], co._pit || []), prevMerged: true };
}
// הוצאות השקעה במושג אחר: חברות שמדווחות את הרכוש הקבוע במושג ״אחר״ (אלי לילי, וריזון, ADP) או בציוד, נפט וגז.
// רק לשנה שאין לה אף מושג מהרשימה הרגילה, ורק כשבדיוק אחד מהמושגים האלה מדווח לאותה שנה. שניים ומעלה (למשל קרקעות נפט וגם ציוד אחר)
// לא מחוברים, כי לא ברור אם אחד מהם כבר כלול בשני, ואז ההשקעות לא ידועות. תשלומים נטו אחרי מכירות, רכישות נדל״ן והשקעות שלא שולמו לא נכנסים
const CAPEX_ALT = ['PaymentsToAcquireOtherPropertyPlantAndEquipment', 'PaymentsToAcquireOtherProductiveAssets', 'PaymentsToAcquireMachineryAndEquipment', 'PaymentsToAcquireOilAndGasPropertyAndEquipment', 'PaymentsToExploreAndDevelopOilAndGasProperties'];
function capexAlt(facts, base, pit) {
  const per = CAPEX_ALT.map(n => series(facts, [n], true, pit, false, false));
  const ends = new Set(per.flatMap(x => Object.keys(x))), out = { ...base };
  for (const e of ends) { if (near(base, e) != null) continue; const hit = per.map(x => x[e]).filter(v => v != null); if (hit.length === 1) out[e] = hit[0]; }
  return out;
}
// הרווח ששייך לבעלי המניות הרגילות, ישירות מהדוחות (niA), והרווח של כל הקבוצה כולל חלק המיעוט (niF, להשוואה מול התזרים, שגם הוא של כל הקבוצה).
// המקור: הסעיף ״רווח שזמין לבעלי המניות הרגילות״. אליו חוזר רווח שהוקצה רק לניירות משתתפים (מניות חסומות של עובדים), כי הוא לא של מיעוט ולא של מניות בכורה.
// בלי הסעיף הזה: הרווח שמיוחס לחברה האם (או הרווח המלא פחות חלק המיעוט), פחות דיבידנד למניות בכורה.
// הרווח לא עולה מעל הרווח של החברה האם (למשל רווח חשבונאי מפדיון מניות בכורה אצל ג׳נרל מוטורס ב־2025)
const OWN = { av: ['NetIncomeLossAvailableToCommonStockholdersBasic'], nil: ['NetIncomeLoss'], pl: ['ProfitLoss'], nci: ['NetIncomeLossAttributableToNoncontrollingInterest'], nciR: ['NetIncomeLossAttributableToRedeemableNoncontrollingInterest'],
  pref: ['PreferredStockDividendsIncomeStatementImpact', 'DividendsPreferredStock', 'PreferredStockDividendsPremiumDiscountAndIssuanceCosts'], part: ['UndistributedEarningsAllocatedToParticipatingSecurities', 'ParticipatingSecuritiesDistributedAndUndistributedEarningsLossBasic', 'UndistributedEarningsLossAllocatedToParticipatingSecuritiesBasic'] };
function ownProfit(p) {
  const n = x => typeof x === 'number' && isFinite(x), z = x => n(x) ? x : 0, out = {};
  const par = n(p.nil) ? p.nil : n(p.pl) ? p.pl - z(p.nci) - z(p.nciR) : null;
  let a = null;
  if (n(p.av)) { a = p.av; if (n(par) && a < par && z(p.part) > 0) a = Math.min(par, a + p.part); if (n(p.nil) && a > p.nil) a = p.nil; }
  else if (n(par)) a = par - Math.max(0, z(p.pref));
  // בקרה: כשהרווח למניה כפול מספר המניות קרוב הרבה יותר לרווח שבדוח מאשר למתוקן, הסעיף שנמצא חלקי (למשל רק מפעילות נמשכת, או סוג מניה אחד), ואין תיקון.
  // היוצא מן הכלל: חלק המיעוט שדווח מסביר בדיוק את הפער (ברסטורנט ברנדס המניות המדוללות כוללות גם את יחידות המיעוט)
  if (n(a) && n(p.ni) && n(p.es)) {
    const near = (x, y, e) => Math.abs(x - y) <= e * Math.max(Math.abs(x), Math.abs(y)), es = [1, 1e3, 1e6].map(k => p.es * k).find(v => near(v, p.ni, 0.1));
    if (es != null && !near(a, es, 0.05) && Math.abs(a - es) > 2 * Math.abs(p.ni - es) && !(n(p.pl) && z(p.nci) + z(p.nciR) > 0 && near(a, p.pl - z(p.nci) - z(p.nciR), 0.03))) a = null;
  }
  if (n(a)) out.niA = Math.round(a * 10) / 10;
  if (n(p.pl)) out.niF = Math.round(p.pl * 10) / 10;
  return out;
}
// ארבעת הרבעונים האחרונים והמאזן האחרון, מהדוח הרבעוני האחרון שהוגש אחרי הדוח השנתי. לכל נתון שוטף: השנה המלאה, ועוד מתחילת השנה הזו, פחות אותה תקופה בשנה שעברה.
// רק ממושג אחד שיש לו את שלושת החלקים, ושהערך השנתי שלו הוא זה שנשמר בשנה האחרונה. נתון שחסר לא מושלם ולא נחשב אפס
const QFLOW = ['rev', 'ni', 'ocf', 'capex', 'opInc', 'intExp', 'sbc', 'dna'], QBAL = ['eq', 'pref', 'ltd', 'debtTot', 'ltdNc', 'ltdCur', 'ltdPart', 'std', 'cash', 'sti', 'curA', 'curL', 'assets'];
function quarter(facts, L) {
  const g = facts['us-gaap'] || {}, rows = (n, u0) => { const f = g[n]; return f ? (f.units[u0 || 'USD'] || []) : []; };
  const isQ = u => /^10-Q/.test(u.form || '');
  let E = null, filed = null;
  for (const n of [...C.ni, ...C.rev]) for (const u of rows(n)) if (isQ(u) && u.start && u.end > L.end && Math.abs(days(L.end, u.start)) <= 10 && (!E || u.end > E)) { E = u.end; filed = u.filed; }
  if (!E || days(L.end, E) < 60 || days(L.end, E) > 330) return null;
  const last = a => a.length ? a.reduce((x, y) => y.filed > x.filed ? y : x) : null, len = days(L.end, E);
  // ארבעת הרבעונים האחרונים של מושג אחד, במיליונים. fy: הערך השנתי שלו
  const ttm = n => {
    const r = rows(n).filter(u => u.start && /^10-[KQ]/.test(u.form || ''));
    const y = last(r.filter(u => Math.abs(days(u.end, L.end)) <= 10 && days(u.start, u.end) >= 330 && days(u.start, u.end) <= 400)), a = last(r.filter(u => u.end === E && Math.abs(days(L.end, u.start)) <= 10));
    const b = a && last(r.filter(u => Math.abs(days(u.end, E) - 365) <= 12 && Math.abs(days(u.start, u.end) - days(a.start, a.end)) <= 12));
    if (!(y && a && b)) return null; const o = { v: (y.val + a.val - b.val) / 1e6, fy: y.val / 1e6 };
    // כשהתקופה המקבילה סווגה מחדש אחרי הדוח השנתי והשנה המלאה עוד לפי הסיווג הקודם (האניוול 2026: 30.6 מיליארד ירדו ל־14.7 אחרי שחלק מהחברה הופרד),
    // החיבור מערבב שתי חברות שונות, ולכן אין נתון של ארבעה רבעונים
    const b0 = last(r.filter(u => u.filed <= y.filed && Math.abs(days(u.end, E) - 365) <= 12 && Math.abs(days(u.start, u.end) - days(a.start, a.end)) <= 12));
    if (b0 && yearBasis(y.val, b0.val, b.val, days(a.start, a.end) / 365) === 'old') o.mix = true;
    // אותם ארבעה רבעונים שנה קודם, לצמיחה: השנה הקודמת, ועוד התקופה המקבילה, פחות התקופה שלפניה
    const y1 = last(r.filter(u => Math.abs(days(u.end, L.end) - 365) <= 12 && days(u.start, u.end) >= 330 && days(u.start, u.end) <= 400)), c = last(r.filter(u => Math.abs(days(u.end, E) - 730) <= 14 && Math.abs(days(u.start, u.end) - days(a.start, a.end)) <= 12));
    if (y1 && c) o.p = (y1.val + b.val - c.val) / 1e6; return o;
  };
  const o = { end: E, filed }, rd = v => Math.round(v * 10) / 10;
  for (const k of QFLOW) { if (typeof L[k] !== 'number') continue; for (const n of k === 'capex' ? [...C.capex, ...CAPEX_ALT] : C[k]) { const x = ttm(n); if (x && Math.abs(x.fy - L[k]) <= 0.01 * Math.abs(L[k]) + 0.1) { if (x.mix && k !== 'ni') { (o.mix ||= []).push(k); break; } o[k] = rd(x.v); if (k === 'rev' && x.p > 0) o.revP = rd(x.p); break; } } }
  // הרווח של בעלי המניות הרגילות ושל כל הקבוצה, באותה דרך. כשחלק מהסעיפים לא מדווחים ברבעון, הפער של השנה האחרונה נשאר
  if (typeof o.ni === 'number') {
    const p = {}, miss = new Set(); for (const [k, names] of Object.entries(OWN)) for (const n of names) { const x = ttm(n); if (x) { p[k] = x.v; break; } if (rows(n).some(u => u.start && Math.abs(days(u.end, L.end)) <= 10 && days(u.start, u.end) >= 330)) miss.add(k); }
    const w = ownProfit(p), gap = typeof L.niA === 'number' ? L.niA - L.ni : 0;
    // תיקון רק בחברה שגם השנה המלאה שלה מתוקנת, או כשהסעיף עצמו (רווח לבעלי המניות הרגילות) דווח ברבעון
    if (typeof p.av === 'number' && w.niA != null && !miss.has('part')) { if (Math.abs(w.niA - o.ni) > 0.15) o.niA = w.niA; } else if (gap) o.niA = rd(o.ni + gap);
    if (typeof p.pl === 'number') { if (Math.abs(w.niF - o.ni) > 0.15) o.niF = w.niF; } else if (typeof L.niF === 'number') o.niF = rd(o.ni + L.niF - L.ni);
  }
  for (const k of QBAL) for (const n of C[k]) { const x = last(rows(n).filter(u => !u.start && isQ(u) && u.end === E)); if (x && !(ZERO_NOT_FINAL.has(k) && x.val === 0 && o[k] == null && C[k].indexOf(n) < C[k].length - 1 && C[k].some(m => m !== n && last(rows(m).filter(u => !u.start && isQ(u) && u.end === E && u.val > 0))))) { o[k] = rd(x.val / 1e6); break; } }
  // DebtCurrent הוא כל החוב לשנה הקרובה, ולכן הלוואות קצרות שמתחתיו לא נוספות שוב (סטרייקר 2026)
  if (o.std > 0 && o.std <= o.ltdCur && ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent'].every(n => !rows(n).some(u => !u.start && isQ(u) && u.end === E)) && rows('DebtCurrent').some(u => isQ(u) && u.end === E && rd(u.val / 1e6) === o.ltdCur)) o.std = 0;
  // LongTermDebtAndCapitalLeaseObligations הוא החוב הארוך בלי החלק השוטף. כשבדוח השנתי נבחר סעיף שכולל אותו (יוניון פסיפיק), והמספר של סוף השנה באותו סעיף
  // ועוד החלק השוטף שווים לסך החוב, גם ברבעון החלק השוטף נוסף
  { const n = 'LongTermDebtAndCapitalLeaseObligations', at = (m, e, f) => { const x = last(rows(m).filter(u => !u.start && u.end === e && f(u))); return x ? x.val / 1e6 : null; }, v = at(n, E, isQ), v0 = at(n, L.end, () => true);
    const cur = C.ltdCur.map(m => at(m, L.end, () => true)).find(x => x > 0), near = (a, b) => Math.abs(a - b) <= 0.005 * Math.max(Math.abs(a), Math.abs(b));
    if (v > 0 && v0 > 0 && cur > 0 && o.ltdCur > 0 && typeof L.ltd === 'number' && near(o.ltd, rd(v)) && [L.ltd, L.bsDebt, (L.bsDebt || 0) - (L.std || 0)].some(X => X > 0 && Math.abs(v0 + cur - X) <= Math.max(0.005 * X, 0.25 * cur) && Math.abs(v0 - X) > 0.6 * cur)) { if (!(o.ltdNc > 0)) o.ltdNc = rd(v); o.ltd = rd(v + o.ltdCur); } }
  // שינוי במספר המניות בשנה האחרונה, משני מספרים מאותו דוח, כך שפיצול כבר מתואם בשניהם
  for (const n of C.sh) { const r = rows(n, 'shares').filter(u => u.start && isQ(u) && days(u.start, u.end) < 100), a = last(r.filter(u => u.end === E)), b = a && r.find(u => u.accn === a.accn && Math.abs(days(u.end, E) - 365) <= 12); if (a && b && b.val > 0) o.shG = Math.round(a.val / b.val * 1e4) / 1e4; }
  return o;
}
// הדוחות התקופתיים האחרונים: [סוף התקופה, K לשנתי או Q לרבעוני, יום ההגשה], מהישן לחדש. לשורה של הדוח האחרון והבא
export function reports(facts) {
  const g = facts['us-gaap'] || {}, by = {};
  for (const n of [...C.assets, ...C.ni, ...C.rev]) for (const u of ((g[n] || {}).units || {}).USD || []) { if (!/^10-[KQ]$/.test(u.form || '') || !u.accn || !(u.end <= u.filed)) continue; const b = by[u.accn] = by[u.accn] || { e: u.end, k: u.form[3], f: u.filed }; if (u.end > b.e) b.e = u.end; }
  const o = {}; for (const b of Object.values(by)) if (days(b.e, b.f) < 200 && (!o[b.e] || b.f < o[b.e][2])) o[b.e] = [b.e, b.k, b.f];
  return Object.values(o).sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-6);
}
// מספר המניות ביחידות. חלק מהחברות מתייגות אותו באלפים או במיליונים (נוטניקס, טמפוס, מקדונלד׳ס), ולפעמים פי אלף יותר מדי. הקנה מידה נקבע לפי הרווח
// חלקי הרווח למניה (עד 30% הפרש, בגלל מניות בכורה ומניות מדוללות), ובשנה בלי רווח למניה לפי השנים האחרות. בלי ראיה לא משנים
const KS = [1, 1e3, 1e6, 1e-3];
const kOf = (sh, ni, eps) => { if (!(sh > 0) || !ni || !eps || Math.abs(eps) < 0.03 || ni * eps < 0) return null; const q = ni / eps / sh; return KS.find(k => Math.abs(q / k - 1) < 0.3) || null; };
const shScale = (sh, nis, eps) => { for (const n of nis) { const k = kOf(sh, n, eps); if (k) return k; } return null; };
function compact(t, cik, j) {
  const facts = j.facts || {}, s = {};
  for (const [k, names] of Object.entries(C)) s[k] = series(facts, names, FLOW.has(k), false, k === 'rev', ZERO_NOT_FINAL.has(k));
  s.capex = capexAlt(facts, s.capex, false);
  const own = Object.fromEntries(Object.entries(OWN).map(([k, names]) => [k, series(facts, names, true, false, false, false)]));
  // סופי שנים: לפי ההכנסות או הרווח. תאריכים שרחוקים פחות מ־15 יום זה מזה הם אותה שנה (מושגים שמדווחים יום אחר), נשאר המאוחר
  const raw = [...new Set([...Object.keys(s.ni), ...Object.keys(s.rev)])].sort(), ends = [];
  for (const e of raw) { if (ends.length && days(ends[ends.length - 1], e) < 15) ends[ends.length - 1] = e; else ends.push(e); }
  ends.splice(0, Math.max(0, ends.length - 16));
  const ps = pitSeries(j);
  // תאריכי סוף שנה של המאזן לא תמיד זהים ביום, אז מחפשים ערך קרוב (עד 10 ימים)
  // לכל שנה גם מספר המניות והרווח למניה כפי שהוגשו לראשונה (shF, epsF) וכפי שתוקנו בדוח הבא (shR, epsR), לזיהוי פיצולים באתר
  const years = ends.map(e => {
    const r = { end: e };
    for (const k of Object.keys(C)) { const v = near(s[k], e); if (v != null) r[k] = fmt(k, v); }
    const nis = [near(s.ni, e), near(own.av, e), near(own.nil, e)].filter(v => v != null), sh0 = near(s.sh, e); let k0 = sh0 != null ? shScale(sh0, nis, near(s.eps, e)) : null;
    if (sh0 > 0 && !k0) { const o = ends.map(x => [near(s.sh, x), near(s.ni, x), near(s.eps, x)]).map(x => [x[0], kOf(x[0], x[1], x[2])]).filter(x => x[1]).sort((a, b) => Math.abs(Math.log(a[0] / sh0)) - Math.abs(Math.log(b[0] / sh0)))[0]; if (o && Math.abs(Math.log(o[0] / sh0)) < Math.log(4)) k0 = o[1]; }
    if (k0 && k0 !== 1) r.sh = Math.round(sh0 * k0);
    // המספר כפי שהוגש לראשונה וכפי שתוקן: כל אחד בקנה המידה שמקרב אותו למספר של השנה (פיצול לא מגיע לפי 30)
    const fit = v => { if (!(v > 0) || !(r.sh > 0)) return v; const k = KS.find(k => Math.abs(Math.log(v * k / r.sh)) < Math.log(30)); return k ? v * k : v; };
    for (const k of ['sh', 'eps']) { const v = near(ps[k], e); if (v) { const z = k === 'sh' ? fit : x => x; r[k + 'F'] = fmt(k, z(v.val)); if (v.rv != null) r[k + 'R'] = fmt(k, z(v.rv)); } }
    // niA ו־niF נשמרים רק כשהם שונים מהרווח שנבחר (ni)
    const o = ownProfit(Object.assign(Object.fromEntries(Object.keys(OWN).map(k => { const v = near(own[k], e); return [k, v == null ? null : v / 1e6]; })), typeof r.ni === 'number' && typeof r.eps === 'number' && typeof r.sh === 'number' ? { ni: r.ni, es: r.eps * r.sh / 1e6 } : null));
    for (const k of ['niA', 'niF']) if (o[k] != null && typeof r.ni === 'number' && Math.abs(o[k] - r.ni) > 0.15) r[k] = o[k];
    // סכום טבלת הפירעון, רק כשיש בה לפחות שלוש שנים
    const ms = ['m1', 'm2', 'm3', 'm4', 'm5', 'mA'].filter(k => typeof r[k] === 'number');
    if (ms.length >= 3) r.debtMat = Math.round(ms.reduce((a, k) => a + r[k], 0) * 10) / 10;
    // הפירעון בשנה הקרובה נשמר לבד (curM): הוא החלק השוטף רק כשהחוב הארוך לא כולל אותו, וזה נקבע באתר מול המאזן או טבלת הפירעון
    if (typeof r.m1 === 'number') r.curM = r.m1;
    for (const k of ['m1', 'm2', 'm3', 'm4', 'm5', 'mA']) delete r[k];
    return r;
  });
  const q = years.length ? quarter(facts, years[years.length - 1]) : null;
  // שווי הציבור (public float) מהעמוד הראשון של הדוח השנתי: שווי השוק של המניות שאינן בידי בעלי עניין, בתאריך מסוים
  const fl = ((facts.dei || {}).EntityPublicFloat || { units: {} }).units.USD || [];
  // f: תאריך ההגשה של הדוח שבו השווי פורסם. ערך אפס או שלילי הוא טעות בדיווח
  const float = fl.filter(u => /^10-K/.test(u.form || '') && u.val > 0).map(u => ({ d: u.end, f: u.filed, v: Math.round(u.val / 1e5) / 10 }))
    .sort((a, b) => a.d < b.d ? -1 : 1).filter((u, i, a) => !i || u.d !== a[i - 1].d).slice(-16);
  return { t, cik, name: j.entityName || '', upd: new Date().toISOString().slice(0, 10), unit: 'USD millions, shares in units, eps in USD', src: 'SEC EDGAR companyfacts', years, ...(q ? { q } : {}), rep: reports(facts), float, _pit: compactPit(t, ps, ends) };
}
async function main() {
  if (!UA) { console.error('Missing SEC_UA: add a repository secret named SEC_UA with a name and email, for example "Neria name@example.com" (Settings, Secrets and variables, Actions).'); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(PIT, { recursive: true });
  const map = await get('https://www.sec.gov/files/company_tickers.json');
  const list = Object.values(map).map(x => ({ t: String(x.ticker).toUpperCase().replace(/-/g, '.'), cik: String(x.cik_str).padStart(10, '0') }));
  const byT = Object.fromEntries(list.map(x => [x.t, x]));
  const extra = fs.existsSync('data/edgar-extra.txt') ? fs.readFileSync('data/edgar-extra.txt', 'utf8').split(/\s+/).map(s => s.trim().toUpperCase()).filter(s => /^[A-Z.]{1,6}$/.test(s)) : [];
  const PREV = fs.existsSync('data/edgar-cik-prev.json') ? JSON.parse(fs.readFileSync('data/edgar-cik-prev.json', 'utf8')) : {};
  const MISSING = fs.existsSync(MISS_FILE) ? JSON.parse(fs.readFileSync(MISS_FILE, 'utf8')) : {};
  let want = [...process.argv.slice(2), ...String(process.env.TICKERS || '').split(/[\s,]+/)].map(s => s.trim().toUpperCase()).filter(s => /^[A-Z.]{1,6}$/.test(s));
  if (!want.length) {
    const seen = new Set(), all = [];
    for (const x of [...extra.map(t => byT[t]).filter(Boolean), ...list.slice(0, TOP)]) if (!seen.has(x.t)) { seen.add(x.t); all.push(x.t); }
    const age = t => { try { return Date.now() - fs.statSync(path.join(OUT, t + '.json')).mtimeMs; } catch { return Infinity; } };
    const ageOf = t => { try { return Date.now() - Date.parse(JSON.parse(fs.readFileSync(path.join(OUT, t + '.json'), 'utf8')).upd); } catch { return Infinity; } };
    // שמות בלי נתונים שימושיים (בעיקר חברות זרות שלא מגישות דוחות שנתיים כאן) לא מקבלים קובץ, ולכן נראים ישנים בכל יום.
    // הם נרשמים ב־data/edgar-missing.json ומנוסים שוב רק פעם בחודש, ובסוף התור, כדי שלא יתפסו את המקומות של חברות עם נתונים.
    // שאר החברות נכנסות לפי הוותק של הקובץ, מהישן לחדש, כך שכל החברות מתעדכנות בסבב.
    const tried = t => Date.parse(MISSING[t] || '') || 0;
    const due = all.filter(t => process.env.FORCE || ageOf(t) > STALE || !fs.existsSync(path.join(PIT, t + '.json')));
    const ag = t => Math.min(ageOf(t), 1e15), known = due.filter(t => !MISSING[t]).sort((p, q) => ag(q) - ag(p));
    const retry = due.filter(t => MISSING[t] && (process.env.FORCE || Date.now() - tried(t) > MISS_RETRY)).sort((p, q) => tried(p) - tried(q));
    want = [...known, ...retry].slice(0, MAX);
  }
  const BS = fs.existsSync('data/edgar-bs.json') ? JSON.parse(fs.readFileSync('data/edgar-bs.json', 'utf8')) : {};
  const CF = fs.existsSync('data/edgar-cf.json') ? JSON.parse(fs.readFileSync('data/edgar-cf.json', 'utf8')) : {};
  let ok = 0, miss = [];
  for (const t of want) {
    const x = byT[t]; if (!x) { miss.push(t); continue; }
    try {
      let j = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${x.cik}.json`), cik = x.cik;
      let c = j ? compact(t, cik, j) : null;
      // דוח שנתי שהוגש ולא נכנס לנתונים המתויגים (ראו missed10K): מוסיפים את הנתונים שלו מקובץ ה־XBRL של הדוח
      let sub0 = null;
      if (j && c && c.years.length) { sub0 = await get(`https://data.sec.gov/submissions/CIK${cik}.json`).catch(() => null);
        const add = await missed10K(sub0, cik, c).catch(e => { console.log('missed 10-K read failed', t, e.message); return null; });
        if (add) { const g = (j.facts['us-gaap'] ||= {}); for (const [n, f] of Object.entries(add.facts)) for (const [u, rows] of Object.entries(f.units)) ((g[n] ||= { units: {} }).units[u] ||= []).push(...rows);
          const was = c.years[c.years.length - 1].end; c = compact(t, cik, j); const now = c.years[c.years.length - 1].end;
          // רק כשנוספה שנה: דוח של תקופה קצרה (למשל אחרי מיזוג) לא נותן שנה שלמה, ואז הנתונים נשארים כמו שהיו
          if (now !== was) { c.late10K = { rep: add.rep, filed: add.filed }; console.log('added a 10-K missing from companyfacts', t, add.rep); } else console.log('10-K missing from companyfacts has no full year', t, add.rep); } }
      // רווח בעלי היחידות הרגילות שמתויג רק בסעיף של החברה עצמה, ולכן לא נמצא ב־companyfacts: מקובץ הדוח השנתי האחרון ומהדוח הרבעוני שאחריו
      if (OWN_TAG[t] && sub0) { const add = await ownTag(sub0, cik, OWN_TAG[t]).catch(e => { console.log('own profit read failed', t, e.message); return []; });
        if (add.length) { (((j.facts['us-gaap'] ||= {}).NetIncomeLossAvailableToCommonStockholdersBasic ||= { units: {} }).units.USD ||= []).push(...add); const l = c.late10K; c = compact(t, cik, j); if (l) c.late10K = l; console.log('own profit from the filing', t, add.length); } }
      const addQ = async (sb, ck) => { const add = await missed10Q(sb, ck, c, j.facts || {}).catch(e => { console.log('missed 10-Q read failed', t, e.message); return null; }); if (!add) return;
        const g = (j.facts['us-gaap'] ||= {}); for (const [n, f] of Object.entries(add.facts)) for (const [u, rows] of Object.entries(f.units)) ((g[n] ||= { units: {} }).units[u] ||= []).push(...rows);
        c = compact(t, cik, j); console.log('added a 10-Q missing from companyfacts', t, add.rep, c.q && c.q.end === add.rep ? '' : 'NO QUARTER'); };
      if (j && c && c.years.length) { const l = c.late10K; await addQ(sub0, cik); if (l) c.late10K = l; c.rep = repOf(sub0, c.rep); }
      // חברת אחזקות חדשה (אקסון מובייל, סיסקו): הדוחות הישנים נמצאים אצל החברה הקודמת. ממזגים: שנים שיש רק אצל הקודמת נשארות,
      // ובשנה שיש בשתיהן החדשה קובעת, ומהקודמת ממלאים רק נתונים שחסרים בחדשה. עד שהחדשה מגישה דוח שנתי, הכול מהקודמת
      if (PREV[t] && PREV[t].cik) { const j2 = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${PREV[t].cik}.json`); if (j2) { const c2 = compact(t, PREV[t].cik, j2); if (c2.years.length) { if (!c || !c.years.length) { j = j2; cik = PREV[t].cik; c = c2; c.prevCik = true; } else { console.log('merged with predecessor', t, PREV[t].cik, j2.entityName || '', c2.years[0].end + '..' + c2.years[c2.years.length - 1].end); c = mergePrev(c, c2); } } } }
      if (c && c.prevCik) { const sn = await get(`https://data.sec.gov/submissions/CIK${x.cik}.json`).catch(() => null); await addQ(sn, x.cik); c.prevCik = true; c.rep = repOf(sn, c.rep); }
      if (!c || !c.years.length) { miss.push(t); continue; }
      // קוד הענף של הרשות (SIC), כדי לזהות בנקים, חברות ביטוח וקרנות נדל״ן כמו באתר
      const sub = sub0 && cik === x.cik ? sub0 : await get(`https://data.sec.gov/submissions/CIK${cik}.json`).catch(() => null);
      if (sub && Number(sub.sic)) c.sic = Number(sub.sic);
      // חוב מטבלת המאזן בדוח (data/edgar-bs.json), לשנים בלי סעיף חוב מתויג
      const bs = (BS.t || {})[t] || {};
      applyDebt(c, bs); applySti(c, (BS.ca || {})[t]);
      // הוצאות השקעה מדוח התזרים עצמו (scripts/cashflow.mjs)
      if (CF[t]) applyCf(c, CF[t]);
      // סכומים חד־פעמיים גדולים, לבדיקת החוב (oneoff.mjs)
      addOneOff(c, j.facts || {});
      const pit = c._pit; delete c._pit;
      fs.writeFileSync(path.join(OUT, t + '.json'), JSON.stringify(c));
      fs.writeFileSync(path.join(PIT, t + '.json'), JSON.stringify({ t, upd: c.upd, sic: c.sic, unit: c.unit, note: 'each value as first filed in a 10-K, choosing the concept filed first; filed = first filing date of revenue or net income; fd = filing date of a field filed more than 30 days later, and of shR/epsR (prior-year values as restated in the next 10-K)', years: pit, float: c.float }));
      ok++;
    } catch (e) { console.log('error', t, e.message); miss.push(t); }
  }
  // רישום השמות בלי נתונים, ומחיקה של מי שקיבל נתונים
  { const now = new Date().toISOString(), m = { ...MISSING }; for (const t of miss) if (!fs.existsSync(path.join(OUT, t + '.json'))) m[t] = now; for (const t of want) if (!miss.includes(t)) delete m[t];
    fs.writeFileSync(MISS_FILE, JSON.stringify(Object.fromEntries(Object.entries(m).sort()), null, 0)); }
  const have = fs.readdirSync(OUT).filter(f => /^[A-Z.]+\.json$/.test(f) && f !== 'index.json').map(f => f.replace(/\.json$/, '')).sort();
  // אם אף חברה לא נקראה (למשל הרשות לא זמינה), התאריך נשאר, והריצה הבאה באותו יום תנסה שוב (scripts/due.mjs)
  const IX = path.join(OUT, 'index.json'); fs.writeFileSync(IX, JSON.stringify({ upd: ok || !want.length || !fs.existsSync(IX) ? new Date().toISOString() : JSON.parse(fs.readFileSync(IX, 'utf8')).upd, count: have.length, tickers: have }));
  console.log('leak', JSON.stringify(LEAK));
  if (ok) fs.writeFileSync(path.join(PIT, '_leak.json'), JSON.stringify({ upd: new Date().toISOString(), note: 'fields: values written. oldLate: fields where the old tag choice would have taken a value first filed more than 30 days after the year report; oldLateDiff: of those, value differs by more than 1%. lateFields: fields first filed more than 30 days after the year report (now dated and dropped until filed)', ...LEAK }));
  console.log(`updated ${ok}, missing ${miss.length}${miss.length ? ': ' + miss.slice(0, 30).join(' ') : ''}, total ${have.length}`);
}
export { compact, ownProfit, quarter, parseInstance, repOf, tagRows };
if (!process.env.EDGAR_NO_RUN) main().catch(e => { console.error(e); process.exit(1); });
