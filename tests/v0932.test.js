// בדיקות לגרסה 0.9.32: הגדרות ישנות שמורות בדפדפן, שנה של השקעה כבדה בצמיחה שהמחיר מניח, ושורה כשלא נבדק אם התחזיות ירדו.
// הכול על נתונים מדומים. הרצה: SA_HTML=path node v0932.test.js   (צריך jsdom)
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
const WEB = /manifest\.webmanifest/.test(html);
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const M = 1e6;
const inc = (date, rev, ni, sh = 1000) => ({ date, fiscalYear: date.slice(0, 4), reportedCurrency: 'USD', revenue: rev * M, netIncome: ni * M, weightedAverageShsOutDil: sh * M, operatingIncome: Math.abs(ni) * 1.3 * M, interestExpense: 100 * M, epsDiluted: ni / sh });
// חברה יציבה מומצאת. capex: הוצאות השקעה בשנה האחרונה, dna: פחת
function co(o = {}) {
  const ni = [1500, 1300, 1150, 1000, 900];
  const rows = [0, 1, 2, 3, 4].map(i => inc(`${2025 - i}-12-31`, 10000 - i * 400, ni[i]));
  const ocf = 2400, capex = o.capex ?? 600, dna = o.dna ?? 500;
  return {
    'search-symbol': [{ symbol: 'TEST', name: 'Test Co', exchange: 'NYSE', currency: 'USD' }], 'search-name': [],
    profile: [{ companyName: 'Test Co', price: 60, marketCap: 1000 * M * 60, country: 'US', sector: 'Industrials', industry: 'Industrial - Machinery' }],
    'income-statement': rows, quarter: [],
    'balance-sheet-statement': rows.map(r => ({ date: r.date, totalStockholdersEquity: 8000 * M, totalDebt: 2000 * M, cashAndShortTermInvestments: 1000 * M, totalCurrentAssets: 6000 * M, totalCurrentLiabilities: 4000 * M })),
    'cash-flow-statement': rows.map((r, i) => ({ date: r.date, operatingCashFlow: (i ? 2000 : ocf) * M, capitalExpenditure: -(i ? 500 : capex) * M, netIncome: r.netIncome, stockBasedCompensation: 0, depreciationAndAmortization: (i ? 450 : dna) * M })),
    ratios: [2025, 2024, 2023, 2022].map(y => ({ date: `${y}-12-31`, priceToEarningsRatio: 18 })),
    'analyst-estimates': [[2026, 10500, 1600], [2027, 11000, 1700], [2028, 11500, 1800]].map(([y, r, n]) => ({ date: `${y}-12-31`, revenueAvg: r * M, netIncomeAvg: n * M, epsAvg: n / 1000 })),
    'treasury-rates': [{ date: '2026-12-18', year10: 5 }]
  };
}
async function analyze(f, set) {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message));
    const RD = w.Date, NOW = Date.parse('2026-12-20T12:00:00Z'); class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } } w.Date = FD;
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = async u => {
      if (/data\/(filings|edgar)\//.test(u)) return { ok: false, status: 404, json: async () => ({}) };
      const ep = (u.match(/stable\/([a-z-]+)/) || [])[1]; const r = /period=quarter/.test(u) ? (ep === 'income-statement' ? f.quarter : []) : f[ep]; return { ok: true, status: 200, json: async () => r || [] };
    };
    w.localStorage.setItem('sa.key.fmp', 'fmpKEY1234fmpKEY1234igP5');
    if (set !== undefined) w.localStorage.setItem('sa4.set', JSON.stringify(set));
  } });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  await wait(150);
  const stored0 = w.localStorage.getItem('sa4.set'), erpMed0 = $('t-erpMed') ? $('t-erpMed').value : null;
  if ($('goBtn').disabled) return { skip: true };
  $('q').value = 'TEST'; $('goForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
  for (let i = 0; i < 60 && !d.querySelector('#report .hero'); i++) await wait(150);
  await wait(200);
  const tx = s => [...d.querySelectorAll(s)].map(x => x.textContent.replace(/\s+/g, ' ').trim());
  const kpi = tx('#report .kpi')[0] || '', calc = tx('#report .calc li');
  return { w, d, $, errs, stored0, erpMed0, stored: w.localStorage.getItem('sa4.set'), why: tx('#report .why li'), impl: +((kpi.match(/(-?[\d.]+)%/) || [])[1]), hurdle: calc.find(t => /^תשואה נדרשת/.test(t)) || '', implTxt: calc.find(t => /^צמיחה שהמחיר מניח/.test(t)) || tx('#report p').find(t => /המחיר מניח שהתזרים/.test(t)) || '' };
}
(async () => {
  if (!WEB) { console.log('v0932 tests: 0 passed, 0 failed (provider path only on the GitHub build)'); process.exit(0); }
  // 1. בלי הגדרות שמורות: תשואה נדרשת 10% (5 + 5), אין שורת הגדרות, ושום דבר לא נשמר
  const a = await analyze(co());
  ok(!a.errs.length, 'clean start: no errors', a.errs);
  ok(/10\.0%/.test(a.hurdle), 'clean start: required return 10%', a.hurdle);
  ok(!a.why.some(t => /ההגדרות בדפדפן/.test(t)), 'clean start: no settings line', a.why);
  ok(a.stored === null, 'clean start: nothing saved when settings are the defaults', a.stored);
  // 2. הגדרות שמורות מגרסה ישנה (כל ההגדרות, עם ברירות המחדל של 0.8.0 עד 0.8.4): עוברות לברירות המחדל של היום
  const old = { rfDef: 4.84, erpLow: 7, erpMed: 10, erpHigh: 20, mosLow: 10, mosMed: 15, mosHigh: 30, watch: 15, haircut: 20, prem: 15, capX: 1.8, country: 20, earlyMult: 20, cycCut: 30, wInd: 40, wHist: 35, wGro: 25, mktPE: 16.6, reitMult: 15, ctryPrem: 1.5, termG: 2.5, relGap: 15, bull: 10, dcfGap: 35, minMcap: 300, priceMin: 5, insiderHigh: 75, growthClass: 15, growthPass: 20, growthHist: 10, reboundGap: 15, stableTol: 5, pyPass: 8, pyBorder: 3, levPass: 2, levBorder: 4, runPass: 1.5, fpPass: 2, fpBorder: 3, floorPass: 30, floorBorder: 70 };
  const b = await analyze(co(), old);
  ok(!b.errs.length, 'old settings: no errors', b.errs);
  ok(b.erpMed0 === '5', 'old settings: medium risk premium back to 5 on load', b.erpMed0);
  ok(/10\.0%/.test(b.hurdle), 'old settings: required return 10%, not 15%', b.hurdle);
  ok(Math.abs(b.impl - a.impl) < 0.5, 'old settings: implied growth as with a clean start', [a.impl, b.impl]);
  ok(b.stored === null && !b.why.some(t => /ההגדרות בדפדפן/.test(t)), 'old settings: rewritten as nothing changed', [b.stored, b.why]);
  // 3. ישנה, עם שינוי אמיתי (צמיחה ארוכת טווח 3): השינוי נשאר, ברירות המחדל הישנות לא, ושורה בתוצאה
  const c = await analyze(co(), { ...old, termG: 3 });
  ok(/10\.0%/.test(c.hurdle), 'old settings with a change: required return 10%', c.hurdle);
  ok(c.$('t-termG').value === '3', 'old settings with a change: the change kept', c.$('t-termG').value);
  ok(JSON.stringify(JSON.parse(c.stored || 'null')) === JSON.stringify({ v: 2, ch: { termG: 3 } }), 'old settings with a change: only the change saved', c.stored);
  ok(c.why.some(t => /ההגדרות בדפדפן הזה שונות מברירות המחדל/.test(t) && /3 במקום 2\.5/.test(t)), 'settings line names the change', c.why);
  // 4. שינוי בפורמט החדש, גם לערך שהיה ברירת מחדל ישנה (פרמיה 10): נשאר, כי הוא נשמר כשינוי
  const e = await analyze(co(), { v: 2, ch: { erpMed: 10 } });
  ok(/15\.0%/.test(e.hurdle) && e.why.some(t => /10 במקום 5/.test(t)), 'a saved change in the new format stays, with the line', [e.hurdle, e.why]);
  // 5. שנה של השקעה כבדה (השקעות 1,500 מול פחת 500, פי 3): הצמיחה מחושבת מהתזרים מפעילות פחות הפחת, ולכן נמוכה יותר
  const h0 = await analyze(co({ capex: 600 })), h1 = await analyze(co({ capex: 1500 }));
  ok(!/פי [\d.]+ מהפחת/.test(h0.implTxt), 'normal year: no heavy-investment sentence', h0.implTxt);
  ok(/פי 3 מהפחת/.test(h1.implTxt) && /1\.9 מיליארד/.test(h1.implTxt), 'heavy year: the sentence names 3 times depreciation and operating cash flow less depreciation', h1.implTxt);
  ok(h1.impl < h0.impl + 0.5, 'heavy year: implied growth from 1,900 (operating cash flow less depreciation), not 900', [h0.impl, h1.impl]);
  { const v = k => (h1.$('f-' + k) || {}).value; ok(v('ocfTTM') === '2400' && v('dnaTTM') === '500', 'operating cash flow and depreciation shown in the editor', [v('ocfTTM'), v('dnaTTM')]); }
  // השקעות פי 1.4 מהפחת: לא שנה כבדה
  const h2 = await analyze(co({ capex: 700 }));
  ok(!/מהפחת/.test(h2.implTxt), '1.4 times depreciation is not a heavy year', h2.implTxt);
  // 6. כיוון התחזיות לא נבדק (מסלול הספק): שורה מתחת למסקנה
  ok(a.why.some(t => /לא נבדק אם תחזיות האנליסטים ירדו/.test(t)), 'forecasts not checked: line under the verdict', a.why);
  console.log(`v0932 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
