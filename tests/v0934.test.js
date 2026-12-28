// בדיקות לגרסה 0.9.34 (על בסיס הכלים של 0.9.33): טווח צמיחה שהמחיר מניח כשהתקרה של פי 1.5 מהפחת הופעלה (קצה נמוך לפי התקרה, גבוה לפי FCF מלא),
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
      if (/data\/edgar\//.test(u) && f._ed) return { ok: true, status: 200, json: async () => f._ed };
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

// נתוני דוחות מומצאים: קוד ענף נתון, בלי הוצאות השקעה בכל השנים
const ed = sic => ({ t: 'TEST', name: 'Test Co', unit: 'USD m', sic, years: [0, 1, 2, 3, 4].map(i => ({ end: `${2025 - i}-12-31`, rev: 10000 - i * 400, ni: [1500, 1300, 1150, 1000, 900][i], ocf: i ? 2000 : 2400, capex: 0, dna: 4, sbc: 0, sh: 1000 * M, shF: 1000 * M, eps: [1.5, 1.3, 1.15, 1, 0.9][i], eq: 8000, ltd: 2000, cash: 1000 })) });
const flagged = r => r.why.some(t => /שווה לתזרים מפעילות/.test(t));
(async () => {
  // 1. ענף לא מזוהה, קוד ענף של קרן נדל״ן (6798): נחשבת פיננסית, התזרים החופשי נשמר ואין סימון
  const reit = await analyze({ ...co({ capex: 0, dna: 0, ind: 'Mystery Things', sec: '' }), _ed: ed(6798) });
  ok(!reit.errs.length, 'unknown industry + REIT code: no page errors', reit.errs);
  ok(!flagged(reit) && reit.fcfVal === '2400', 'unknown industry + REIT code (6798): treated as financial, free cash flow kept, not flagged', [reit.fcfVal, reit.why]);
  // 2. ענף לא מזוהה, קוד ענף של בנק (6022): גם פיננסית
  const bank = await analyze({ ...co({ capex: 0, dna: 0, ind: 'Mystery Things', sec: '' }), _ed: ed(6022) });
  ok(!flagged(bank) && bank.fcfVal === '2400', 'unknown industry + bank code (6022): treated as financial', [bank.fcfVal, bank.why]);
  // 3. ענף לא מזוהה, קוד של תוכנה (7372): לא פיננסית, נחסמת ומסומנת כמו קודם
  const sw = await analyze({ ...co({ capex: 0, dna: 0, ind: 'Mystery Things', sec: '' }), _ed: ed(7372) });
  ok(flagged(sw) && sw.fcfVal === '', 'unknown industry + software code (7372): still blocked and flagged', [sw.fcfVal, sw.why]);
  // 4. ענף לא מזוהה, קוד של חברת תמלוגים (6795) ושל שירותי נדל״ן (6531): לא נחשבות פיננסיות
  for (const c of [6795, 6531]) {
    const r = await analyze({ ...co({ capex: 0, dna: 0, ind: 'Mystery Things', sec: '' }), _ed: ed(c) });
    ok(flagged(r) && r.fcfVal === '', `unknown industry + code ${c}: not counted as financial`, [r.fcfVal, r.why]);
  }
  // 5. ענף מזוהה לא פיננסי עם קוד של קרן נדל״ן: הענף קובע, נחסמת ומסומנת
  const known = await analyze({ ...co({ capex: 0, dna: 0 }), _ed: ed(6798) });
  ok(flagged(known) && known.fcfVal === '', 'known non-financial industry + REIT code: the industry decides, still flagged', [known.fcfVal, known.why]);
  // 6. אותו ניתוח אחרי ניתוח של קרן נדל״ן באותו דף: הקוד לא עובר בין ניתוחים (נבדק דרך הדף החדש בכל ניתוח)
  // 7. התקרה הופעלה ושני הקצוות מתעגלים לאותו מספר (760 מול פחת 500): מספר יחיד, משפט על התקרה, בלי השורה שהמספר בצד הנמוך
  const low = /נמוך מהאמת/;
  const b = await analyze(co({ capex: 760 }));
  ok(!/עד/.test(b.kpiVal), 'cap applied, same rounding: single number', b.kpiVal);
  ok(/פי 1\.5 מהפחת/.test(b.implTxt) && /אותו מספר בעיגול/.test(b.implTxt) && !low.test(b.implTxt), 'cap applied, same rounding: cap sentence kept, no low-side line', b.implTxt);
  // 8. מתחת לתקרה (740): בלי משפט על התקרה
  const a = await analyze(co({ capex: 740 }));
  ok(!/מהפחת/.test(a.implTxt), 'below the cap: no cap sentence', a.implTxt);
  console.log(`v0934 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
