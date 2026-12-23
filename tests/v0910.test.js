// גרסה 0.9.10: לקוח גדול שמופיע ליד התשובות, תקופת המדידה בהנחיה, והכנסות השנה השנייה בחיפוש השני
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
const wait = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
async function run(numbers, answers, fill) {
  const prompts = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://claude.test/', beforeParse(w) {
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
    const cp = o => JSON.parse(JSON.stringify(o));
    w.claude = { use: async n => n === 'sample' ? { limits: async () => ({ webSearch: true }), json: async p => { prompts.push(p); await wait(5);
      if (/comprehensive/.test(p)) return { error: 'skip' };
      if (/Find a few missing figures/.test(p)) return cp(fill || { ticker: 'TST', fields: {} });
      if (/judge EVERY statement/.test(p)) return cp(answers);
      return cp(numbers); } } : null };
  } });
  const w = dom.window, d = w.document; await wait(150);
  d.getElementById('q').value = 'TST'; d.getElementById('goForm').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(1500);
  const row = () => [...d.querySelectorAll('#report tr')].find(t => /אין תלות בלקוח אחד/.test(t.textContent));
  const st = () => { const t = row(); const c = t && t.querySelector('td.st'); return c ? c.className : ''; };
  return { d, prompts, st };
}
const F = (v, p) => ({ value: v, period: p || '2026-12-22', source: 'https://example.com/a' });
const base = { ticker: 'TST', name: 'Test Chips Inc', industry: 'Semiconductors', fy1End: '2028-01-30', reportingCurrency: 'USD',
  fields: { name: { value: 'Test Chips Inc' }, country: { value: 'us' }, productRevenue: { value: 'yes' }, biotech: { value: 'no' }, price: F(100), shares: F(1000), niTTM: F(9000), revTTM: F(15000), revPeak: F(15000), niPeak: F(9000), revGrowth: F(40), eps1: F(12, 'FY ending Jan 2028'), eps2: F(15, 'FY ending Jan 2029'), ni1: F(12000), ni2: F(15000), debt: F(1000), cash: F(5000) },
  history: [2022, 2023, 2024, 2025, 2026].map((y, i) => ({ year: y, fiscalYearEnd: `${y}-01-30`, revenue: 4000 + i * 2000, netIncome: 1500 + i * 1000, pe: 30 })),
  revForecast: [{ year: 2027, fiscalYearEnd: '2027-01-31', revenue: 18000 }, { year: 2028, fiscalYearEnd: '2028-01-30', revenue: 24000 }, { year: 2030, fiscalYearEnd: '2030-01-27', revenue: 36000 }] };
const ansWith = (where, pct, a) => { const o = { ticker: 'TST', answers: { noDependence: { a, sure: 'high', why: 'שלושה לקוחות.', source: 'https://example.com/b' } } };
  if (where === 'top') o.answers.maxCustomerPct = pct; else o.answers.noDependence.maxCustomerPct = pct; return o; };
(async () => {
  // 1. הנתון ליד התשובות נקרא: 21% → לא
  let r = await run(base, ansWith('top', 21, 'yes'));
  ok(/s-fail/.test(r.st()), 'top-level 21% → fail: ' + r.st());
  // 2. בתוך התשובה עדיין נקרא: 13% → כן, גם כשהתשובה אומרת לא
  r = await run(base, ansWith('in', 13, 'no'));
  ok(/s-pass/.test(r.st()), 'inside 13% → pass: ' + r.st());
  // 3. ההנחיה: תקופת המדידה ותאריך סוף הרבעון
  const ap = r.prompts.find(p => /judge EVERY statement/.test(p));
  ok(/never a single quarter/.test(ap) && /latest full fiscal year/.test(ap), 'period in prompt');
  ok(/give the date it ended/.test(ap), 'quarter end date in prompt');
  // 4. החיפוש השני מבקש הכנסות לשנה שאחרי FY1 כשהן חסרות
  const fp = r.prompts.find(p => /Find a few missing figures/.test(p));
  ok(fp && /- rev2:/.test(fp), 'fill asks rev2 when missing');
  // 5. ולא מבקש כשהן כבר בתחזית
  const b2 = JSON.parse(JSON.stringify(base)); b2.revForecast.push({ year: 2029, fiscalYearEnd: '2029-01-28', revenue: 30000 });
  r = await run(b2, ansWith('in', 13, 'yes'));
  const fp2 = r.prompts.find(p => /Find a few missing figures/.test(p));
  ok(!fp2 || !/- rev2:/.test(fp2), 'fill skips rev2 when in forecast');
  // 6. הכנסות מהחיפוש השני משמשות לשולי הרווח
  r = await run(base, ansWith('in', 13, 'yes'), { ticker: 'TST', fields: { rev2: F(30000, 'FY ending Jan 2029') } });
  const t = r.d.getElementById('report').textContent.replace(/\s+/g, ' ');
  const m = t.match(/שולי הרווח הצפויים \(?\s*([\d.]+)%/);
  ok(m && Math.abs(+m[1] - 50) < 0.6, 'margin from fill rev2 (got ' + (m && m[1]) + ')');
  console.log(`v0910 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
