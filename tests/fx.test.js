// בדיקות לגרסה 0.7.1: המרת מטבע ויחס מניות (TSM, ASML, NVO), ניקוי תוצאה קודמת, שנים רווחיות לפי הנתונים, ספירה אחידה של השאלות, ורוחב צר.
// הרצה: SA_HTML=path/to/stock-analyzer-vX.html node fx.test.js   (צריך jsdom)
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 500) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const IS = (y, rev, ni, sh, cur) => ({ date: `${y}-12-31`, fiscalYear: String(y), reportedCurrency: cur, revenue: rev, netIncome: ni, weightedAverageShsOutDil: sh, operatingIncome: ni * 1.15 });

// טייוואן סמיקונדקטור: דוחות בדולר טייוואני, יחידה בארה״ב = 5 מניות
function tsm(o = {}) {
  const sh = 2.593e10, price = 300, adr = sh / 5;
  const est = o.usdEst
    ? [{ date: '2026-12-31', netIncomeAvg: 7.3e10, epsAvg: 14, revenueAvg: 1.55e11 }, { date: '2027-12-31', netIncomeAvg: 8.6e10, epsAvg: 16.6, revenueAvg: 1.83e11 }, { date: '2028-12-31', netIncomeAvg: 9.8e10, epsAvg: 19, revenueAvg: 2.1e11 }]
    : [{ date: '2026-12-31', netIncomeAvg: 2.3e12, epsAvg: 88.7, revenueAvg: 4.9e12 }, { date: '2027-12-31', netIncomeAvg: 2.7e12, epsAvg: 104, revenueAvg: 5.8e12 }, { date: '2028-12-31', netIncomeAvg: 3.1e12, epsAvg: 120, revenueAvg: 6.6e12 }];
  return {
    'search-symbol': [{ symbol: 'TSM', name: 'Taiwan Semiconductor Manufacturing Company Limited', exchange: 'NYSE', currency: 'USD' }], 'search-name': [],
    profile: [{ companyName: 'Taiwan Semiconductor Manufacturing Company Limited', price, marketCap: o.badMcap ? sh * price : adr * price, country: 'TW', sector: 'Technology', industry: 'Semiconductors' }],
    'income-statement': [IS(2025, 3.81e12, 1.72e12, sh, 'TWD'), IS(2024, 2.894e12, 1.173e12, sh, 'TWD'), IS(2023, 2.162e12, 8.38e11, sh, 'TWD'), IS(2022, 2.264e12, 1.017e12, sh, 'TWD'), IS(2021, 1.587e12, 5.97e11, sh, 'TWD')],
    'balance-sheet-statement': [{ cashAndCashEquivalents: 2.5e12, totalDebt: 9.5e11, totalAssets: 7.0e12, totalStockholdersEquity: 4.6e12 }],
    'analyst-estimates': est,
    quote: o.noFx ? [] : [{ symbol: 'TWDUSD', price: 0.0315, timestamp: 1797500000 }]
  };
}
// ASML: דוחות באירו, מניה רגילה בארה״ב
function asml(o = {}) {
  const sh = 3.88e8, price = 1000, k = o.usdEst ? 1.17 : 1;
  const est = [{ date: '2026-12-31', netIncomeAvg: 1.05e10 * k, epsAvg: 27 * k, revenueAvg: 3.5e10 * k }, { date: '2027-12-31', netIncomeAvg: 1.2e10 * k, epsAvg: 31 * k, revenueAvg: 3.9e10 * k }];
  if (o.past) est.push({ date: '2025-12-31', netIncomeAvg: 9.4e9 * k, epsAvg: 24 * k, revenueAvg: 3.26e10 * k });
  return {
    'search-symbol': [{ symbol: 'ASML', name: 'ASML Holding N.V.', exchange: 'NASDAQ', currency: 'USD' }], 'search-name': [],
    profile: [{ companyName: 'ASML Holding N.V.', price, marketCap: sh * price, country: 'NL', sector: 'Technology', industry: 'Semiconductor Equipment & Materials' }],
    'income-statement': [IS(2025, 3.27e10, 9.6e9, sh, 'EUR'), IS(2024, 2.83e10, 7.57e9, sh, 'EUR'), IS(2023, 2.756e10, 7.84e9, sh, 'EUR'), IS(2022, 2.117e10, 5.62e9, sh, 'EUR'), IS(2021, 1.861e10, 5.88e9, sh, 'EUR')],
    'balance-sheet-statement': [{ cashAndCashEquivalents: 1.2e10, totalDebt: 3.5e9 }],
    'analyst-estimates': est,
    quote: [{ symbol: 'EURUSD', price: 1.17, timestamp: 1797500000 }]
  };
}
// נובו נורדיסק: דוחות בכתר דני, יחידה בארה״ב = מניה אחת. השער מגיע רק בכיוון ההפוך (USDDKK)
function nvo() {
  const sh = 4.44e9, price = 50;
  return {
    'search-symbol': [{ symbol: 'NVO', name: 'Novo Nordisk A/S', exchange: 'NYSE', currency: 'USD' }], 'search-name': [],
    profile: [{ companyName: 'Novo Nordisk A/S', price, marketCap: sh * price, country: 'DK', sector: 'Healthcare', industry: 'Drug Manufacturers - General' }],
    'income-statement': [IS(2025, 3.09e11, 1.02e11, sh, 'DKK'), IS(2024, 2.902e11, 1.008e11, sh, 'DKK'), IS(2023, 2.322e11, 8.37e10, sh, 'DKK'), IS(2022, 1.769e11, 5.55e10, sh, 'DKK'), IS(2021, 1.408e11, 4.78e10, sh, 'DKK')],
    'balance-sheet-statement': [{ cashAndCashEquivalents: 2.5e10, totalDebt: 1.0e11 }],
    'analyst-estimates': [{ date: '2026-12-31', netIncomeAvg: 1.0e11, epsAvg: 22.5, revenueAvg: 3.15e11 }, { date: '2027-12-31', netIncomeAvg: 1.08e11, epsAvg: 24.5, revenueAvg: 3.35e11 }],
    quoteBySym: { USDDKK: [{ symbol: 'USDDKK', price: 6.37, timestamp: 1797500000 }] }
  };
}
// חברת ערך אמריקאית עם 5 שנים רווחיות בנתונים
function valueCo() {
  const sh = 1.5e10;
  return {
    'search-symbol': [{ symbol: 'VALU', name: 'Value Phones Inc.', exchange: 'NASDAQ', currency: 'USD' }], 'search-name': [],
    profile: [{ companyName: 'Value Phones Inc.', price: 200, marketCap: sh * 200, country: 'US', sector: 'Technology', industry: 'Consumer Electronics' }],
    'income-statement': [IS(2025, 4.1e11, 1.12e11, sh, 'USD'), IS(2024, 3.91e11, 9.4e10, sh, 'USD'), IS(2023, 3.83e11, 9.7e10, sh, 'USD'), IS(2022, 3.94e11, 1.0e11, sh, 'USD'), IS(2021, 3.66e11, 9.5e10, sh, 'USD')],
    'balance-sheet-statement': [{ cashAndCashEquivalents: 6e10, totalDebt: 1e11 }],
    'analyst-estimates': [{ date: '2026-12-31', netIncomeAvg: 1.2e11, epsAvg: 8.1, revenueAvg: 4.3e11 }, { date: '2027-12-31', netIncomeAvg: 1.3e11, epsAvg: 8.8, revenueAvg: 4.5e11 }, { date: '2028-12-31', netIncomeAvg: 1.4e11, epsAvg: 9.5, revenueAvg: 4.7e11 }]
  };
}
const claudeTSM = (o = {}) => ({
  ticker: 'TSM', name: 'Taiwan Semiconductor Manufacturing', sector: 'it', sectorName: 'Information Technology', sectorPE: { value: 16.2, source: 'https://example.com/pe', period: 'Dec 2026' },
  fy1End: '2027-12-31', reportingCurrency: 'TWD', marketCap: 1555800,
  fx: o.noFx ? undefined : { usdPerUnit: 0.0315, date: '2026-12-17', source: 'https://example.com/fx' }, adrRatio: { value: 5, source: 'https://example.com/adr' },
  history: [{ year: 2023, fiscalYearEnd: '2023-12-31', revenue: 2162000, netIncome: 838000 }, { year: 2024, fiscalYearEnd: '2024-12-31', revenue: 2894000, netIncome: 1173000 }, { year: 2025, fiscalYearEnd: '2025-12-31', revenue: 3810000, netIncome: 1720000 }],
  revForecast: [{ year: 2026, fiscalYearEnd: '2026-12-31', revenue: 5589904, netIncome: 2867997 }, { year: 2027, fiscalYearEnd: '2027-12-31', revenue: 7720999, netIncome: 3865501 }, { year: 2028, fiscalYearEnd: '2028-12-31', revenue: 9765628, netIncome: 4883711 }],
  fields: { name: { value: 'Taiwan Semiconductor' }, country: { value: 'other' }, productRevenue: { value: 'yes' }, biotech: { value: 'no' }, price: { value: 300 }, shares: { value: 25930 },
    insiderPct: { value: 6 }, revGrowth: { value: 31 }, revGrowth3y: { value: 20 }, profitYears: { value: 20 }, revTTM: { value: 3810000 }, revPeak: { value: 3810000 }, niTTM: { value: 1720000 }, niPeak: { value: 1720000 },
    ni1: { value: 3865501 }, ni2: { value: 4883711 }, rev2: { value: 9765628 }, dilution: { value: 0 }, cash: { value: 2500000 }, debt: { value: 950000 } }
});
const allYes = (t, sure) => ({ ticker: t, answers: Object.fromEntries(['competence', 'oneTime', 'noDependence', 'aiSafe', 'founderStays', 'cyclical', 'fcNotWorse', 'predictable', 'noJump', 'noDivTrap', 'leader', 'momentum'].map(k => [k, { a: 'yes', sure }])) });

function page({ now = '2026-12-17T10:00:00Z', mode, fmp, numbers, answers, width }) {
  const errs = [], st = { fmp, numbers, answers };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message));
    const RD = w.Date, NOW = Date.parse(now);
    class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } }
    w.Date = FD;
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = async u => {
      const f = st.fmp || {}, ep = (u.match(/stable\/([a-z-]+)/) || [])[1];
      let qq = /period=quarter/.test(u) ? [] : f[ep];
      if (ep === 'quote' && f.quoteBySym) qq = f.quoteBySym[(u.match(/symbol=([A-Z]+)/) || [])[1]] || [];
      return { ok: true, status: 200, json: async () => qq || [] };
    };
    if (mode === 'claude') w.claude = { use: async () => ({ limits: async () => ({ webSearch: true }), json: async p => { await wait(5); if (/comprehensive investment analysis/.test(p)) return { error: 'skip' }; return /judge EVERY/i.test(p) ? st.answers : st.numbers; } }) };
    else w.localStorage.setItem('sa.key.fmp', 'fmpKEY1234fmpKEY1234igP5');
  } });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  const go = async (q, set = {}) => {
    if (!st.ready) { await wait(150); st.ready = true; }
    Object.assign(st, set);
    $('q').value = q; $('goForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
    await wait(mode === 'claude' ? 600 : 450);
    const fv = k => parseFloat(($('f-' + k) || {}).value);
    const report = $('report').textContent;
    const calc = [...d.querySelectorAll('#report .calc li')].map(x => x.textContent);
    const fl = calc.find(t => /^שווי הוגן היום/.test(t));
    return { errs, msg: $('goMsg').textContent, verdict: (d.querySelector('#report .verdict') || {}).textContent, report, fx: (d.querySelector('#report .fx-note') || {}).textContent || '',
      shares: fv('shares'), niTTM: fv('niTTM'), ni1: fv('ni1'), eps1: $('f-eps1').value, rev2: fv('rev2'), cash: fv('cash'), price: fv('price'),
      cols: [...d.querySelectorAll('#report .cols rect title')].map(x => x.textContent), fair: fl ? parseFloat(fl.replace(/,/g, '').match(/\$([\d.]+)/)[1]) : null, srcs: [...d.querySelectorAll('#srcList li')].map(x => x.textContent) };
  };
  return { w, d, go };
}

(async () => {
  // המרת מטבע: TSM, ASML, NVO, ורווח למניה ליחידה שנסחרת בארה״ב מול הידוע (שנת 2025)
  for (const [t, mock, lo, hi, cur] of [['TSM', tsm(), 9.5, 11.5, 'TWD'], ['ASML', asml(), 26.5, 31, 'EUR'], ['NVO', nvo(), 3.3, 3.9, 'DKK']]) {
    const p = page({ fmp: mock }), r = await p.go(t);
    const eps = r.niTTM / r.shares;
    ok(!r.errs.length, t + ': no errors', r.errs);
    ok(!!r.verdict, t + ': analysis runs instead of stopping', r.msg);
    ok(eps >= lo && eps <= hi, `${t}: EPS per US share ${eps.toFixed(2)} in ${lo}-${hi}`, [r.niTTM, r.shares]);
    ok(new RegExp(cur).test(r.fx) && /הומרו לדולר/.test(r.fx), t + ': visible conversion note in result', r.fx);
    ok(/הומרו לדולר/.test(r.msg), t + ': message says figures were converted', r.msg);
    ok(r.srcs.some(s => /^המרת מטבע/.test(s)), t + ': conversion listed in sources');
    ok(isNaN(parseFloat(r.eps1)), t + ': provider EPS (other currency) not used', r.eps1);
    ok(r.price === mock.profile[0].price, t + ': US price kept', r.price);
  }
  {
    const r = await page({ fmp: tsm() }).go('TSM');
    ok(Math.abs(r.shares - 5186) < 5, 'TSM: 25,930M ordinary shares become ~5,186M US shares', r.shares);
    ok(/5 מניות רגילות/.test(r.fx) && /0\.0315/.test(r.fx), 'TSM: note names ratio and rate', r.fx);
    ok(Math.abs(r.ni1 - 2.7e6 * 0.0315) < 100, 'TSM: forecast profit converted from TWD', r.ni1);
    ok(r.fair > 50 && r.fair < 500, 'TSM: fair value per US share is in a sane range', r.fair);
  }
  {
    const r = await page({ fmp: tsm({ usdEst: true }) }).go('TSM');
    ok(Math.abs(r.ni1 - 86000) < 1, 'TSM: forecasts already in USD are left as they are', r.ni1);
  }
  // 0.9.0: תחזית שכבר בדולר בחברה שמדווחת באירו לא מוכפלת שוב בשער (גם בלי שנה שכבר דווחה, וגם איתה)
  for (const [nm, o] of [['EUR forecasts', {}], ['USD forecasts', { usdEst: true }], ['USD forecasts with a reported year', { usdEst: true, past: true }], ['EUR forecasts with a reported year', { past: true }]]) {
    const r = await page({ fmp: asml(o) }).go('ASML');
    ok(Math.abs(r.ni1 - 14040) < 5, 'ASML ' + nm + ': forecast profit in USD is 14,040M, not converted twice', r.ni1);
    ok(!/פחות 20%/.test(r.report), 'ASML ' + nm + ': a developed market gets no country discount');
  }
  {
    const r = await page({ fmp: tsm({ badMcap: true }) }).go('TSM');
    ok(!r.verdict && /יחידה שנסחרת בארה״ב/.test(r.msg), 'TSM: market cap that hides the share ratio stops with a clear message', r.msg);
  }
  {
    const r = await page({ fmp: tsm({ noFx: true }) }).go('TSM');
    ok(!r.verdict && /שער המרה/.test(r.msg) && /TWD/.test(r.msg), 'TSM: no exchange rate stops with a clear message', r.msg);
  }
  {
    const r = await page({ fmp: nvo() }).go('NVO');
    ok(/0\.157/.test(r.fx), 'NVO: inverted USDDKK quote used', r.fx);
  }
  // Claude: אותה המרה כשהמספרים מגיעים מהרשת
  {
    const p = page({ mode: 'claude', numbers: claudeTSM(), answers: allYes('TSM', 'high') }), r = await p.go('TSM');
    ok(!r.errs.length, 'claude TSM: no errors', r.errs);
    ok(!!r.verdict, 'claude TSM: analysis runs', r.msg);
    const eps = r.niTTM / r.shares;
    ok(eps >= 9.5 && eps <= 11.5 && Math.abs(r.shares - 5186) < 5, `claude TSM: EPS per US share ${eps.toFixed(2)}`, [r.niTTM, r.shares]);
    ok(/TWD/.test(r.fx) && /example\.com/.test(r.fx), 'claude TSM: conversion note with source', r.fx);
    const r2 = await page({ mode: 'claude', numbers: claudeTSM({ noFx: true }), answers: allYes('TSM', 'high') }).go('TSM');
    ok(!r2.verdict && /שער המרה/.test(r2.msg), 'claude TSM: no rate stops', r2.msg);
  }
  // הגרף: השנה הנוכחית שעוד לא דווחה מופיעה כתחזית, והתחזיות מומרות פעם אחת בלבד (מספרי קונצנזוס של דצמבר 2026)
  {
    const r = await page({ mode: 'claude', numbers: claudeTSM(), answers: allYes('TSM', 'high') }).go('TSM');
    const col = (y, k) => { const t = r.cols.find(c => c.startsWith(y + ' ' + k)); return t ? parseFloat(t.split(':').pop().replace(/[^\d.]/g, '')) : null; };
    ok(r.cols.some(c => /^2026 הכנסות/.test(c)) && r.cols.some(c => /^2026 רווח/.test(c)), 'chart: current year 2026 shows as a forecast', r.cols);
    ok(Math.abs(col(2027, 'הכנסות') - 242.4) < 2 && Math.abs(col(2027, 'רווח') - 121.4) < 2, 'chart: 2027 forecast = 7.72T and 3.87T TWD at 0.0314', [col(2027, 'הכנסות'), col(2027, 'רווח')]);
    ok(r.cols.filter(c => /הכנסות/.test(c)).length <= 6, 'chart: at most 6 years', r.cols.length);
    const p2 = page({ fmp: tsm() }), r2 = await p2.go('TSM');
    ok(r2.cols.some(c => /^2026 הכנסות/.test(c)), 'chart (provider): current year 2026 shows as a forecast', r2.cols);
  }
  // 1. ניתוח חדש מנקה את התוצאה הקודמת, גם כשהוא נעצר
  {
    const p = page({ fmp: valueCo() });
    const a = await p.go('VALU');
    ok(!!a.verdict && /Value Phones/.test(a.report), 'first analysis shows', a.msg);
    const b = await p.go('TSM', { fmp: tsm({ noFx: true }) });
    ok(!b.verdict && !/Value Phones/.test(b.report) && isNaN(b.niTTM), 'stopped analysis leaves no old result', [b.report.slice(0, 120), b.niTTM]);
    const c = await p.go('VALU', { fmp: valueCo() });
    ok(!!c.verdict, 'analysis works again after a stop', c.msg);
    p.d.getElementById('stopBtn').hidden = false;
    p.d.getElementById('stopBtn').click(); await wait(50);
    ok(!/Value Phones/.test(p.d.getElementById('report').textContent), 'stop button clears the shown result');
  }
  // 2. רווחיות לאורך זמן: 5 שנים רווחיות מתוך 5 שיש בנתונים עוברת
  {
    const r = await page({ fmp: valueCo() }).go('VALU');
    ok(/5, כל השנים שיש בנתונים/.test(r.report), 'profit years: all available years counts as pass', r.report.match(/רווחיות לאורך זמן.{0,60}/));
  }
  // 3. ספירה אחת: ההודעה והתוצאה מציגות את אותם מספרים
  for (const [nm, args, q] of [['provider', { fmp: valueCo() }, 'VALU'], ['claude', { mode: 'claude', numbers: claudeTSM(), answers: allYes('TSM', 'high') }, 'TSM']]) {
    const r = await page(args).go(q);
    const m = r.msg.match(/(\d+) מתוך (\d+) השאלות/), t = r.report.match(/שאלות על העסק: (\d+) מתוך (\d+) נענו/);
    ok(m && t && m[1] === t[1] && m[2] === t[2], nm + ': same question count in message and result', [m && m[0], t && t[0]]);
  }
  // 4. רוחב צר: תיבת הספק ושדה המפתח נערמים אחד מתחת לשני
  ok(/\.keybox \.row>div\{flex:1 1 250px;min-width:0\}/.test(html), 'narrow: key box fields wrap');

  console.log(`fx tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
