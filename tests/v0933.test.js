// בדיקות לגרסה 0.9.33: טווח צמיחה שהמחיר מניח כשהתקרה של פי 1.5 מהפחת הופעלה (קצה נמוך לפי התקרה, גבוה לפי FCF מלא),
// כלל צבע לפי הקצה הגבוה (כולל מקרה אמזון FCF-SBC<=0), הסתייגות רק כשמוצג טווח, בלי הכלל בחברות חשמל/גז/מים ובתזרים שלילי,
// ובדיקת תקינות FCF >= OCF בחברות לא-פיננסיות (עם "אין חישוב" במקום חישוב שגוי על OCF).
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
  const rev0 = o.rev0 ?? 10000, revStep = o.revStep ?? 400;
  const rows = [0, 1, 2, 3, 4].map(i => inc(`${2025 - i}-12-31`, rev0 - i * revStep, ni[i]));
  const ocf = o.ocf ?? 2400, capex = o.capex ?? 600, dna = o.dna !== undefined ? o.dna : 500, sbc = o.sbc ?? 0;
  const price = o.price ?? 60, ind = o.ind || 'Industrial - Machinery', sec = o.sec || (/Utilities/.test(ind) ? 'Utilities' : 'Industrials');
  return {
    'search-symbol': [{ symbol: 'TEST', name: 'Test Co', exchange: 'NYSE', currency: 'USD' }], 'search-name': [],
    profile: [{ companyName: 'Test Co', price, marketCap: 1000 * M * price, country: 'US', sector: sec, industry: ind }],
    'income-statement': rows, quarter: [],
    'balance-sheet-statement': rows.map(r => ({ date: r.date, totalStockholdersEquity: 8000 * M, totalDebt: 2000 * M, cashAndShortTermInvestments: 1000 * M, totalCurrentAssets: 6000 * M, totalCurrentLiabilities: 4000 * M })),
    'cash-flow-statement': rows.map((r, i) => ({ date: r.date, ...(o.fcf != null && !i ? { freeCashFlow: o.fcf * M } : {}), operatingCashFlow: (i ? 2000 : ocf) * M, capitalExpenditure: -(i ? 500 : capex) * M, netIncome: r.netIncome, stockBasedCompensation: (i ? 0 : sbc) * M, depreciationAndAmortization: (i ? 450 : dna) * M })),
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
  const kpiEl = d.querySelector('#report .kpi'), kpiB = kpiEl && kpiEl.querySelector('b'), kpiBr = kpiEl && kpiEl.querySelector('.kpi-br');
  const kpi = kpiEl ? kpiEl.textContent.replace(/\s+/g, ' ').trim() : '', kpiVal = kpiB ? kpiB.textContent.replace(/\s+/g, ' ').trim() : '', kpiCls = kpiB ? kpiB.className : '';
  const calc = tx('#report .calc li');
  const nums = [...kpiVal.matchAll(/(-?[\d.]+)%/g)].map(m => +m[1]);
  return { w, d, $, errs, stored0, erpMed0, stored: w.localStorage.getItem('sa4.set'), fcfVal: $('f-fcfTTM') ? $('f-fcfTTM').value : '', hasDcf: calc.some(t => /^שווי לפי תזרים מזומנים/.test(t)), why: tx('#report .why li'), kpi, kpiVal, kpiCls, kpiBr: kpiBr ? kpiBr.textContent.replace(/\s+/g, ' ').trim() : '', impl: nums[0], implHi: nums[1], hurdle: calc.find(t => /^תשואה נדרשת/.test(t)) || '', implTxt: calc.find(t => /^צמיחה שהמחיר מניח|אין חישוב צמיחה/.test(t)) || tx('#report p').find(t => /המחיר מניח/.test(t)) || '' };
}
async function analyzeAVNoEdgar(capexStr = '0') {
  const errs = [];
  const rows = [0, 1, 2, 3].map(i => ({ fiscalDateEnding: `${2025 - i}-12-31`, reportedCurrency: 'USD', totalRevenue: String((10000 - i * 400) * M), netIncome: String((1500 - i * 150) * M), operatingIncome: String(1900 * M), interestExpense: String(100 * M) }));
  const av = {
    SYMBOL_SEARCH: { bestMatches: [{ '1. symbol': 'NOEX', '2. name': 'NoCapEx Co', '4. region': 'United States', '8. currency': 'USD' }] },
    OVERVIEW: { Symbol: 'NOEX', Name: 'NoCapEx Co', Sector: 'TECHNOLOGY', Industry: 'PREPACKAGED SOFTWARE', Country: 'USA', SharesOutstanding: String(1000 * M), MarketCapitalization: String(60000 * M) },
    GLOBAL_QUOTE: { 'Global Quote': { '05. price': '60' } },
    INCOME_STATEMENT: { annualReports: rows, quarterlyReports: [] },
    BALANCE_SHEET: { annualReports: rows.map(r => ({ fiscalDateEnding: r.fiscalDateEnding, shortLongTermDebtTotal: String(2000 * M), cashAndShortTermInvestments: String(1000 * M), totalShareholderEquity: String(8000 * M), totalCurrentAssets: String(6000 * M), totalCurrentLiabilities: String(4000 * M), commonStockSharesOutstanding: String(1000 * M) })) },
    CASH_FLOW: { annualReports: rows.map(r => ({ fiscalDateEnding: r.fiscalDateEnding, operatingCashflow: String(2400 * M), capitalExpenditures: capexStr, netIncome: r.netIncome })) }
  };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message));
    const RD = w.Date, NOW = Date.parse('2026-12-20T12:00:00Z'); class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } } w.Date = FD;
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = async u => {
      u = String(u);
      if (/data\//.test(u)) return { ok: false, status: 404, json: async () => ({}) };
      if (/alphavantage/.test(u)) { const fn = (u.match(/function=([A-Z_]+)/) || [])[1]; return { ok: true, status: 200, json: async () => av[fn] || {} }; }
      return { ok: false, status: 404, json: async () => ({}) };
    };
    w.localStorage.setItem('sa.key.av', 'AVKEY1234AVKEY12');
  } });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  await wait(150);
  $('q').value = 'NOEX'; $('goForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
  for (let i = 0; i < 80 && !d.querySelector('#report .hero'); i++) await wait(250);
  await wait(200);
  const tx = s => [...d.querySelectorAll(s)].map(x => x.textContent.replace(/\s+/g, ' ').trim());
  const calc = tx('#report .calc li'), kpiB = d.querySelector('#report .kpi b');
  return { errs, fcfVal: $('f-fcfTTM') ? $('f-fcfTTM').value : '', hasDcf: calc.some(t => /^שווי לפי תזרים מזומנים/.test(t)), why: tx('#report .why li'), kpiVal: kpiB ? kpiB.textContent.trim() : '', implTxt: calc.find(t => /^צמיחה שהמחיר מניח|אין חישוב צמיחה/.test(t)) || '' };
}
(async () => {
  if (!WEB) { console.log('v0933 tests: 0 passed, 0 failed (provider path only on the GitHub build)'); process.exit(0); }
  const low = /כנראה נמוך מהאמת/;
  // 1. השקעות מתחת לתקרה (740) ומעט מעל התקרה (760 מול פחת 500): אין קפיצה, מספר יחיד (כי שניהם מתעגלים לאותו אחוז), ובלי הסתייגות טווח
  const a = await analyze(co({ capex: 740 })), b = await analyze(co({ capex: 760 }));
  ok(!a.errs.length && !b.errs.length, 'no errors', [a.errs, b.errs]);
  ok(Number.isFinite(a.impl) && Number.isFinite(b.impl) && Math.abs(a.impl - b.impl) <= 1, 'no jump at 1.5 times depreciation', [a.impl, b.impl]);
  ok(!/עד/.test(a.kpiVal) && !low.test(a.implTxt), 'below the cap: single number, no disclaimer', [a.kpiVal, a.implTxt]);
  ok(!/עד/.test(b.kpiVal) && !low.test(b.implTxt), 'barely above cap with identical rounded pct: single number, no fake range', [b.kpiVal, b.implTxt]);
  // 2. השקעות פי 3 (1,500): מוצג טווח "X% עד Y%" (קצה נמוך לפי תקרה, גבוה לפי FCF מלא), עם הסתייגות
  const c = await analyze(co({ capex: 1500 }));
  ok(/^\d+% עד \d+%$/.test(c.kpiVal) && c.implHi > c.impl + 5, 'heavy year: range displayed in KPI', [c.kpiVal, c.impl, c.implHi]);
  ok(/rng/.test(c.kpiCls), 'heavy year: range class applied to KPI', c.kpiCls);
  ok(Math.abs(c.impl - a.impl) <= 1, 'heavy year: low end matches capped base', [a.impl, c.impl]);
  ok(/פי 3 מהפחת/.test(c.implTxt) && /1\.7 מיליארד/.test(c.implTxt) && low.test(c.implTxt), 'heavy year: capped base, full FCF, and low-side disclaimer shown', c.implTxt);
  // 3. כלל צבע לטווח שחוצה סף (קצה נמוך ירוק, קצה גבוה אדום): נצבע באדום לפי הקצה הגבוה, וגם kpi-br לפי הקצה הגבוה
  const x = await analyze(co({ price: 24, capex: 1800 }));
  ok(/עד/.test(x.kpiVal) && x.impl <= 4.6 && x.implHi >= 20, 'cross-threshold company has low <= 4.6% (green) and high >= 20% (red)', [x.kpiVal, x.impl, x.implHi]);
  ok(/\bs-fail\b/.test(x.kpiCls) && !/\bs-pass\b/.test(x.kpiCls), 'cross-threshold range uses high-end color (s-fail), never low-end', [x.kpiVal, x.kpiCls]);
  ok(/בקצה הגבוה/.test(x.kpiBr), 'kpi-br explains high end to match color', x.kpiBr);
  // 4. מקרה אמזון: FCF חיובי (900), אבל אחרי תגמול במניות (1,000) שלילי (-100) בעוד שהבסיס המוגבל חיובי (1,650 - 1,000 = 650)
  const am = await analyze(co({ capex: 1500, sbc: 1000 }));
  ok(/^\d+% ומעלה$/.test(am.kpiVal), 'Amazon-like case (FCF - SBC <= 0): displays "X% ומעלה"', am.kpiVal);
  ok(/\bs-fail\b/.test(am.kpiCls), 'Amazon-like case: colored s-fail', am.kpiCls);
  ok(/התזרים שלילי/.test(am.kpiBr) && low.test(am.implTxt), 'Amazon-like case: kpi-br notes negative full FCF after SBC and disclaimer shown', [am.kpiBr, am.implTxt]);
  // 5. חברת חשמל עם אותן השקעות: בלי הכלל, מספר יחיד על התזרים החופשי, בלי הסתייגות
  const u = await analyze(co({ capex: 1500, ind: 'Utilities - Regulated Electric' }));
  ok(!/עד/.test(u.kpiVal) && !/מהפחת/.test(u.implTxt) && !low.test(u.implTxt), 'utility: single number, rule does not apply', [u.kpiVal, u.implTxt]);
  ok(Math.abs(u.impl - c.implHi) <= 1, 'utility: matches full FCF high end', [u.impl, c.implHi]);
  // 6. תזרים חופשי שלילי (השקעות 2,600): אין צמיחה שהמחיר מניח
  const n = await analyze(co({ capex: 2600 }));
  ok(!Number.isFinite(n.impl), 'negative free cash flow: no implied growth', n.impl);
  // 7. תזרים חופשי (2,600) גדול מהתזרים מפעילות (2,400): בדיקת סבירות + אין חישוב צמיחה ואין DCF
  const s = await analyze(co({ fcf: 2600 }));
  ok(s.why.some(t => /התזרים החופשי בשנה האחרונה .* גדול מהתזרים מפעילות/.test(t)), 'FCF > OCF is flagged', s.why);
  ok(!Number.isFinite(s.impl) && !s.hasDcf && /אין חישוב צמיחה/.test(s.implTxt), 'FCF > OCF: no implied growth and no DCF', [s.kpiVal, s.hasDcf, s.implTxt]);
  ok(!a.why.some(t => /גדול מהתזרים מפעילות|שווה לתזרים מפעילות/.test(t)), 'normal case: no FCF/OCF flag', a.why);
  // 8. FCF == OCF בחברה לא פיננסית ב־FMP (גם בלי פחת ובלי EDGAR): fcfTTM נשאר ריק, אין DCF, אין חישוב צמיחה, ויש הערת סבירות
  const eq = await analyze(co({ capex: 0, dna: 0 }));
  ok(eq.fcfVal === '' && !eq.hasDcf, 'FMP non-financial FCF == OCF: fcfTTM stays empty and DCF is not computed', [eq.fcfVal, eq.hasDcf]);
  ok(eq.why.some(t => /התזרים החופשי בשנה האחרונה .* שווה לתזרים מפעילות/.test(t)), 'FMP non-financial FCF == OCF is flagged even without D&A', eq.why);
  ok(!Number.isFinite(eq.impl) && /אין חישוב צמיחה/.test(eq.implTxt), 'FMP non-financial FCF == OCF: no implied growth', [eq.kpiVal, eq.implTxt]);
  // 9. FCF == OCF בחברה לא פיננסית ב־Alpha Vantage (בלי EDGAR, capitalExpenditures="0"): fcfTTM ריק, אין DCF ואין צמיחה
  const av0 = await analyzeAVNoEdgar('0');
  ok(!av0.errs.length && av0.fcfVal === '' && !av0.hasDcf, 'AV non-financial capex=0 (no EDGAR): fcfTTM stays empty and no DCF', [av0.errs, av0.fcfVal, av0.hasDcf]);
  ok(av0.why.some(t => /שווה לתזרים מפעילות/.test(t)) && /אין חישוב צמיחה/.test(av0.implTxt), 'AV non-financial capex=0: flagged and no implied growth', [av0.why, av0.implTxt]);
  // 10. FCF == OCF בחברה פיננסית (שוק ההון): לא נחסם ולא מסומן כשגיאת FCF == OCF
  const fn = await analyze(co({ capex: 0, sec: 'Financial Services', ind: 'Capital Markets' }));
  ok(!fn.why.some(t => /שווה לתזרים מפעילות/.test(t)) && fn.fcfVal === '2400', 'financial company FCF == OCF is kept and not falsely flagged', [fn.fcfVal, fn.why]);
  console.log(`v0933 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
