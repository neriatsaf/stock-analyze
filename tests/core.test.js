// בדיקות אוטומטיות לחמשת התיקונים: אופק הזמן, מטבע זר, שווי (צמיחה, מחזוריות, טווח), ביטחון נמוך ובדיקות סבירות, וניסוח המסקנה.
// הרצה: SA_HTML=path/to/stock-analyzer-vX.html node core.test.js   (צריך jsdom)
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));

// FMP mock: a company whose fiscal year ends in late January (NVIDIA style)
function fmpMock(o = {}) {
  const cur = o.cur || 'USD';
  return {
    'search-symbol': [{ symbol: 'NVDX', name: 'Test Chips Inc.', exchange: 'NASDAQ', currency: 'USD' }], 'search-name': [],
    profile: [{ companyName: 'Test Chips Inc.', price: 180, marketCap: 4.4e12, country: 'US', sector: 'Technology', industry: 'Semiconductors' }],
    'shares-float': [{ freeFloat: 96, floatShares: 2.3e10, outstandingShares: 2.44e10 }],
    'income-statement': [
      { date: '2026-01-25', fiscalYear: '2026', reportedCurrency: cur, revenue: 2.0e11, netIncome: 1.1e11, weightedAverageShsOutDil: 2.45e10 },
      { date: '2025-01-26', fiscalYear: '2025', reportedCurrency: cur, revenue: 1.3e11, netIncome: 7.3e10, weightedAverageShsOutDil: 2.48e10 },
      { date: '2024-01-28', fiscalYear: '2024', reportedCurrency: cur, revenue: 6.1e10, netIncome: 3.0e10, weightedAverageShsOutDil: 2.49e10 },
      { date: '2023-01-29', fiscalYear: '2023', reportedCurrency: cur, revenue: 2.7e10, netIncome: 4.4e9, weightedAverageShsOutDil: 2.5e10 }],
    'balance-sheet-statement': [{ cashAndCashEquivalents: 6e10, totalDebt: 1e10 }],
    'analyst-estimates': [
      { date: '2027-01-31', netIncomeAvg: 1.7e11, epsAvg: 7.0, revenueAvg: 3.2e11 },
      { date: '2028-01-30', netIncomeAvg: 2.4e11, epsAvg: 9.8, revenueAvg: 4.3e11 },
      { date: '2029-01-28', netIncomeAvg: 2.8e11, epsAvg: 11.5, revenueAvg: 5.0e11 },
      { date: '2030-01-27', netIncomeAvg: 3.1e11, epsAvg: 12.8, revenueAvg: 5.5e11 }],
    'grades-consensus': [{ strongBuy: 10, buy: 40, hold: 5, sell: 1, strongSell: 0, consensus: 'Buy' }],
    'price-target-consensus': [{ targetConsensus: 250, targetLow: 150, targetHigh: 350 }]
  };
}
const numbersMock = (o = {}) => ({
  ticker: 'MSFT', name: 'Microsoft', sector: 'it', industry: o.industry || '', sectorName: 'Information Technology', sectorPE: { value: 28, source: 'https://example.com/pe', period: 'Dec 2026' },
  fy1End: o.fy1End || '2027-06-30', reportingCurrency: o.cur || 'USD', marketCap: o.mcap || 3576000,
  history: [{ year: 2024, fiscalYearEnd: '2024-06-30', revenue: 245122, netIncome: 88136 }, { year: 2025, fiscalYearEnd: '2025-06-30', revenue: 281724, netIncome: 101832 }, { year: 2026, fiscalYearEnd: '2026-06-30', revenue: 293000, netIncome: 104000 }],
  revForecast: [{ year: 2027, fiscalYearEnd: '2027-06-30', revenue: 330000 }, { year: 2028, fiscalYearEnd: '2028-06-30', revenue: 370000 }],
  fields: { name: { value: 'Microsoft Corp' }, country: { value: 'us' }, productRevenue: { value: 'yes' }, biotech: { value: 'no' }, price: { value: 480 }, shares: { value: o.shares || 7450 },
    insiderPct: { value: 0.1 }, revGrowth: { value: 15 }, revGrowth3y: { value: 14 }, profitYears: { value: 20 }, revTTM: { value: 293000 }, revPeak: { value: 293000 }, niTTM: { value: 104000 }, niPeak: { value: 104000 },
    ni1: { value: 126000 }, ni2: { value: 145000 }, ni3: { value: 165000 }, eps1: { value: 16.9 }, eps2: { value: 19.5 }, eps3: { value: 22.1 }, rev2: { value: 370000 }, dilution: { value: -0.5 }, cash: { value: 80000 }, debt: { value: 60000 } }
});
const allYes = sure => ({ ticker: 'MSFT', answers: Object.fromEntries(['competence', 'oneTime', 'noDependence', 'aiSafe', 'founderStays', 'cyclical', 'fcNotWorse', 'predictable', 'noJump', 'noDivTrap', 'leader', 'momentum'].map(k => [k, { a: 'yes', sure }])) });

async function run({ now, mode, fmp, numbers, answers, q }) {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message));
    const RD = w.Date, NOW = Date.parse(now);
    class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } }
    w.Date = FD;
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = async (u, opt) => { const ep = (u.match(/stable\/([a-z-]+)/) || [])[1]; const qq = /period=quarter/.test(u) ? [] : fmp && fmp[ep]; return { ok: true, status: 200, json: async () => qq || [] }; };
    if (mode === 'claude') w.claude = { use: async () => ({ limits: async () => ({ webSearch: true }), json: async p => { await wait(5); if (/comprehensive investment analysis/.test(p)) return { error: 'skip' }; return /judge EVERY/i.test(p) ? answers : numbers; } }) };
    else w.localStorage.setItem('sa.key.fmp', 'fmpKEY1234fmpKEY1234igP5');
  } });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  await wait(150);
  $('q').value = q; $('goForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await wait(mode === 'claude' ? 600 : 400);
  const txt = sel => [...d.querySelectorAll(sel)].map(x => x.textContent);
  const out = { errs, msg: $('goMsg').textContent, verdict: (d.querySelector('#report .verdict') || {}).textContent, calc: txt('#report .calc li'), kpis: txt('#report .kpi'), notes: txt('#report .note, #report .why li'),
    discTop: (d.querySelector('#report .disc') || {}).textContent, report: ($('report') || {}).textContent || '', labels: txt('label[for^="f-eps"]'),
    fair: null };
  const fl = out.calc.find(t => /^שווי הוגן היום/.test(t)); out.fair = fl ? parseFloat(fl.replace(/,/g, '').match(/\$([\d.]+)/)[1]) : null;
  return out;
}

(async () => {
  // 1. אופק הזמן: השווי לא קופץ בין 30 בדצמבר ל־2 בינואר
  const a = await run({ now: '2026-12-30T10:00:00Z', fmp: fmpMock(), q: 'NVDX' });
  const b = await run({ now: '2027-01-02T10:00:00Z', fmp: fmpMock(), q: 'NVDX' });
  ok(!a.errs.length && !b.errs.length, 'no errors (horizon)', [a.errs, b.errs]);
  ok(a.fair > 0 && b.fair > 0 && Math.abs(a.fair / b.fair - 1) < 0.02, 'fair value stable across Jan 1', [a.fair, b.fair]);
  ok(a.calc.some(t => /שמסתיימת בינואר 2029, בעוד 2\.\d+ שנים/.test(t)), 'target year by company fiscal calendar (FY ending Jan)', a.calc[0]);
  ok(a.labels.join() === b.labels.join() && /2027/.test(a.labels[0]), 'forecast labels follow fiscal years', [a.labels, b.labels]);
  // later in the year the target moves to the next fiscal year, but the discount period moves with it
  const c = await run({ now: '2027-09-01T10:00:00Z', fmp: fmpMock(), q: 'NVDX' });
  ok(c.calc.some(t => /בעוד (1\.[5-9]\d?|2\.[0-4]\d?) שנים/.test(t)), 'discount years between 1.5 and 2.5', c.calc[0]);

  // 2. מטבע זר בלי שער המרה: עוצרים עם הודעה ברורה (ההמרה עצמה נבדקת ב־fx.test.js)
  const f = await run({ now: '2026-12-17T10:00:00Z', fmp: fmpMock({ cur: 'TWD' }), q: 'NVDX' });
  ok(/TWD/.test(f.msg) && /שער המרה/.test(f.msg) && !f.verdict, 'provider: foreign currency without a rate blocked', f.msg);
  const fc = await run({ now: '2026-12-17T10:00:00Z', mode: 'claude', numbers: numbersMock({ cur: 'TWD' }), answers: allYes('high'), q: 'TSM' });
  ok(/TWD/.test(fc.msg) && !fc.verdict, 'claude: foreign currency without a rate blocked', fc.msg);

  // 3. שווי: אין תוספת על צמיחה, שיא מחזור מוריד את השווי, וטווח במקום מספר אחד
  ok(!a.calc.some(t => /צמיחה גבוהה/.test(t)), 'no growth premium on multiple', a.calc);
  ok(/רע\$[\d,.]+.*רגיל\$[\d,.]+.*טוב\$[\d,.]+/.test(a.report), 'fair value shown as a range of three scenarios', a.report.slice(0, 300));
  const h = await run({ now: '2026-12-17T10:00:00Z', mode: 'claude', numbers: numbersMock(), answers: allYes('high'), q: 'MSFT' });
  const cyc = allYes('high'); cyc.answers.cyclical = { a: 'no', sure: 'high' };
  const hc = await run({ now: '2026-12-17T10:00:00Z', mode: 'claude', numbers: numbersMock(), answers: cyc, q: 'MSFT' });
  // מאז 0.8.5 תשובה משוערת על מחזוריות לא מורידה את הרווח כשהענף לא זוהה, ובענף מחזורי לוקחים את מכפיל הסקטור במקום להוריד פעמיים
  ok(hc.fair === h.fair, 'estimated cyclical answer alone does not cut earnings', [h.fair, hc.fair]);
  const hci = await run({ now: '2026-12-17T10:00:00Z', mode: 'claude', numbers: numbersMock({ industry: 'Chemicals' }), answers: allYes('high'), q: 'MSFT' });
  ok(hci.calc.some(t => /שולי הרווח הצפויים .* מול ממוצע של .* חצי מהפער/.test(t)), 'cyclical step explained with margins', hci.calc);
  ok(hci.calc.some(t => /בין מכפיל הענף המחזורי למכפיל הסקטור/.test(t)), 'cyclical industry moves gradually toward the sector multiple after the cut', hci.calc);

  // 4. ביטחון נמוך ובדיקות סבירות
  const lo = await run({ now: '2026-12-17T10:00:00Z', mode: 'claude', numbers: numbersMock(), answers: allYes('low'), q: 'MSFT' });
  ok(lo.notes.some(t => /ביטחון נמוך/.test(t)), 'low-confidence note', lo.notes);
  ok(lo.verdict !== 'עומדת בכללים', 'low confidence cannot confirm the rules', lo.verdict);
  ok(/\(ביטחון נמוך\)/.test(lo.report), 'low-confidence answers marked in table');
  ok(!h.notes.some(t => /בדיקת סבירות/.test(t)), 'consistent numbers: no sanity warnings', h.notes);
  const bad = await run({ now: '2026-12-17T10:00:00Z', mode: 'claude', numbers: numbersMock({ shares: 745 }), answers: allYes('high'), q: 'MSFT' });
  ok(bad.notes.filter(t => /בדיקת סבירות/.test(t)).length >= 2, 'wrong share count triggers sanity warnings', bad.notes);
  ok(h.labels[0] && /2027/.test(h.labels[0]), 'claude: labels from fy1End', h.labels);

  // 5. ניסוח: מסקנה לפי כללים והבהרה ליד המסקנה
  for (const r of [a, h, lo]) {
    ok(['עומדת בכללים', 'גבולית', 'דורשת בדיקה', 'לא עומדת בכללים'].includes(r.verdict), 'verdict wording', r.verdict);
    ok(/לא ייעוץ השקעות/.test(r.discTop || ''), 'one short disclaimer in the result');
    { const m = r.report.replace(/המלצות אנליסטים[\s\S]*?(זו דעתם|לא חלק מהמסקנה)/, '').match(/.{30}(מחיר כניסה|גודל פוזיציה|מתי לשקול מכירה).{30}/); ok(!m, 'no advice wording', m && m[0]); }
    ok(!r.errs.length, 'no script errors', r.errs);
  }
  console.log(`core tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
