// בדיקות לגרסה 0.9.33: שנה של השקעה כבדה עם תקרה של פי 1.5 מהפחת (בלי קפיצה), בלי הכלל בחברות חשמל, גז ומים ובתזרים שלילי,
// השורה שהמספר כנראה נמוך רק כשהתקרה הופעלה, ובדיקת סבירות כשהתזרים החופשי גדול מהתזרים מפעילות.
// הכול על נתונים מדומים. הרצה: SA_HTML=path node v0933.test.js   (צריך jsdom)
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
  const ocf = 2400, capex = o.capex ?? 600, dna = o.dna ?? 500, ind = o.ind || 'Industrial - Machinery', sec = o.ind ? 'Utilities' : 'Industrials';
  return {
    'search-symbol': [{ symbol: 'TEST', name: 'Test Co', exchange: 'NYSE', currency: 'USD' }], 'search-name': [],
    profile: [{ companyName: 'Test Co', price: 60, marketCap: 1000 * M * 60, country: 'US', sector: sec, industry: ind }],
    'income-statement': rows, quarter: [],
    'balance-sheet-statement': rows.map(r => ({ date: r.date, totalStockholdersEquity: 8000 * M, totalDebt: 2000 * M, cashAndShortTermInvestments: 1000 * M, totalCurrentAssets: 6000 * M, totalCurrentLiabilities: 4000 * M })),
    'cash-flow-statement': rows.map((r, i) => ({ date: r.date, ...(o.fcf != null && !i ? { freeCashFlow: o.fcf * M } : {}), operatingCashFlow: (i ? 2000 : ocf) * M, capitalExpenditure: -(i ? 500 : capex) * M, netIncome: r.netIncome, stockBasedCompensation: 0, depreciationAndAmortization: (i ? 450 : dna) * M })),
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
  if (!WEB) { console.log('v0933 tests: 0 passed, 0 failed (provider path only on the GitHub build)'); process.exit(0); }
  const low = /כנראה נמוכה מהאמת/;
  // 1. השקעות פי 1.48 ופי 1.52 מהפחת (740 ו־760 מול 500): כמעט אותה צמיחה, והשורה רק כשהתקרה הופעלה
  const a = await analyze(co({ capex: 740 })), b = await analyze(co({ capex: 760 }));
  ok(!a.errs.length && !b.errs.length, 'no errors', [a.errs, b.errs]);
  ok(Number.isFinite(a.impl) && Number.isFinite(b.impl) && Math.abs(a.impl - b.impl) <= 1, 'no jump at 1.5 times depreciation', [a.impl, b.impl]);
  ok(!low.test(a.implTxt) && !/מהפחת/.test(a.implTxt), 'below the cap: all spending counted, no line', a.implTxt);
  ok(low.test(b.implTxt) && /פי 1\.5 מהפחת/.test(b.implTxt), 'above the cap: the cap and the low-side line are shown', b.implTxt);
  // 2. השקעות פי 3 (1,500): נספרות 750, החישוב מתחיל מ־1,650 (2,400 פחות 750), והצמיחה נמוכה יותר מאשר על התזרים החופשי (900)
  const c = await analyze(co({ capex: 1500 }));
  ok(/פי 3 מהפחת/.test(c.implTxt) && /1\.7 מיליארד/.test(c.implTxt) && low.test(c.implTxt), 'heavy year: capped spending and the base are named', c.implTxt);
  ok(Math.abs(c.impl - a.impl) <= 1, 'heavy year: about the same growth as with spending at the cap (base 1,650 against 1,660)', [a.impl, c.impl]);
  // 3. חברת חשמל עם אותן השקעות: בלי הכלל, החישוב על התזרים החופשי
  const u = await analyze(co({ capex: 1500, ind: 'Utilities - Regulated Electric' }));
  ok(!/מהפחת/.test(u.implTxt), 'utility: the rule does not apply', u.implTxt);
  ok(u.impl > c.impl + 5, 'utility: growth from free cash flow (900), higher than from the capped base', [u.impl, c.impl]);
  // 4. תזרים חופשי שלילי (השקעות 2,600): אין צמיחה שהמחיר מניח, גם כשהתזרים מפעילות פחות הפחת חיובי
  const n = await analyze(co({ capex: 2600 }));
  ok(!Number.isFinite(n.impl), 'negative free cash flow: no implied growth', n.impl);
  // 5. תזרים חופשי (2,600) גדול מהתזרים מפעילות (2,400): בדיקת סבירות
  const s = await analyze(co({ fcf: 2600 }));
  ok(s.why.some(t => /התזרים החופשי בשנה האחרונה .* גדול מהתזרים מפעילות/.test(t)), 'free cash flow above operating cash flow is flagged', s.why);
  ok(!a.why.some(t => /גדול מהתזרים מפעילות/.test(t)), 'normal case: no such flag', a.why);
  console.log(`v0933 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
