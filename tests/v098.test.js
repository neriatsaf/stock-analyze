// בדיקות לגרסה 0.9.8, מבדיקת הדיוק: שנת התחזית הראשונה, שיא מול השנה האחרונה, הערות על החיפוש, שמות שנים וניסוח המכפיל.
// הרצה: SA_HTML=path/to/stock-analyzer-vX.html node v095.test.js   (צריך jsdom)
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 500) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const QIDS = ['competence', 'oneTime', 'noDependence', 'aiSafe', 'founderStays', 'cyclical', 'fcNotWorse', 'predictable', 'noJump', 'noDivTrap', 'leader', 'momentum'];
const hist = (pe = true) => [2022, 2023, 2024, 2025, 2026].map((y, i) => ({ year: y, fiscalYearEnd: `${y}-09-27`, revenue: 390000 + i * 20000, netIncome: 95000 + i * 9000, dilutedEps: 6 + i * 0.6, freeCashFlow: 100000 + i * 8000, operatingCashFlow: 110000 + i * 8000, equity: 60000, ...(pe ? { pe: 27 + i } : {}) }));
const numbers = (o = {}) => {
  const an = o.an;
  const f = { name: { value: 'Testfruit Inc.' }, country: { value: 'us' }, productRevenue: { value: 'yes' }, biotech: { value: 'no' }, price: { value: 342 }, shares: { value: 14532 },
    insiderPct: { value: 0.1 }, revGrowth: { value: 8 }, revGrowth3y: { value: 7 }, profitYears: { value: 10 }, revTTM: { value: 478834 }, revPeak: { value: 478834 }, niTTM: { value: 132175 }, niPeak: { value: 132175 },
    ni1: { value: 135566 }, ni2: { value: 149497 }, ni3: { value: 161204 }, eps1: { value: 9.43 }, eps2: { value: 10.5 }, eps3: { value: 11.49 }, eps4: { value: 11.95 }, eps5: { value: 12.64 }, rev2: { value: 567000 }, dilution: { value: -2.4 }, cash: { value: 56722 }, debt: { value: 80111 }, fcfTTM: { value: 136056 }, sbcTTM: { value: 13789 } };
  for (const k of o.drop || []) delete f[k];
  return { ticker: 'TFRT', name: 'Testfruit Inc.', sector: 'it', industry: 'Computer Hardware', sectorName: 'Information Technology', sectorPE: { value: 26, source: 'https://example.com/pe', period: 'Dec 2026' },
    fy1End: '2027-09-25', reportingCurrency: 'USD', marketCap: 4970000, history: hist(!o.noPe), fields: f, ...(an ? { analysts: { rating: 'buy', count: 40, target: an, date: '2026-12-22', source: 'https://example.com/an' } } : {}) };
};
const cheap = an => { const n = numbers({ an }); n.fields.price.value = 60; n.marketCap = 872000; return n;
};
const answers = (over = {}) => ({ ticker: 'TFRT', answers: Object.assign(Object.fromEntries(QIDS.map(k => [k, { a: 'yes', sure: 'high', why: 'אין סימן לבעיה', source: 'https://example.com/a' }])), Object.fromEntries(Object.entries(over).map(([k, v]) => [k, 'source' in v ? v : { ...v, source: 'https://example.com/' + k }]))) });

async function run({ nums, ans, fill }) {
  const errs = [], prompts = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message));
    const RD = w.Date, NOW = Date.parse('2026-12-23T06:00:00Z');
    class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } }
    w.Date = FD; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
    w.claude = { use: async () => ({ limits: async () => ({ webSearch: true }), json: async p => { prompts.push(p); await wait(5); if (/comprehensive investment analysis/.test(p)) return { error: 'skip' }; if (/judge EVERY/i.test(p)) return ans; if (/Find a few missing figures/.test(p)) return fill || { error: 'not_found' }; return nums; } }) };
  } });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  await wait(150);
  $('q').value = 'TFRT'; $('goForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await wait(900);
  const txt = sel => [...d.querySelectorAll(sel)].map(x => x.textContent.replace(/\s+/g, ' ').trim());
  const rows = [...d.querySelectorAll('#report .checks > .ckl li')].map(li => ({ cls: (li.querySelector('.dot') || {}).className || '', t: li.textContent.replace(/\s+/g, ' ').trim() }));
  let main = null; try { main = w.eval('LAST && LAST.main'); } catch (e) {}
  return { errs, prompts, w, d, rows, head: txt('#report .ck-head .small')[0] || '', why: txt('#report .why li'), tick: txt('#report .tick')[0] || '', scenH: txt('#report .scen-h')[0] || '', verdict: txt('#report .verdict')[0] || '', src: txt('#srcList li'), fields: Object.fromEntries([...d.querySelectorAll('[id^="f-"]')].filter(e => e.value !== '').map(e => [e.id.slice(2), e.value])), main };
}
const row = (r, name) => r.rows.find(x => x.t.startsWith(name)) || { cls: '', t: '' };

(async () => {
  // 1. החיפוש נתן שנה ראשונה מוקדמת מדי: התחזיות זזות שנה קדימה, והשווי זהה להרצה הנכונה
  const good = numbers(), early = numbers();
  early.fy1End = '2026-09-25';
  Object.assign(early.fields, { eps1: { value: 8.9 }, eps2: { value: 9.43 }, eps3: { value: 10.5 }, eps4: { value: 11.49 }, eps5: { value: 11.95 }, ni1: { value: 129888 }, ni2: { value: 135566 }, ni3: { value: 149497 } });
  early.revForecast = [{ year: 2028, fiscalYearEnd: '2028-09-30', revenue: 567000 }];
  let r1 = await run({ nums: good, ans: answers() }), r2 = await run({ nums: early, ans: answers() });
  ok(!r1.errs.length && !r2.errs.length, 'no errors', r1.errs.concat(r2.errs));
  const sc = r => [...r.d.querySelectorAll('#report .scen > div')].map(x => x.textContent.replace(/\s+/g, '')).join('|');
  const base = r => sc(r).split('|')[1];
  ok(base(r1) === base(r2) && r2.fields.eps1 === '9.43' && r2.fields.eps2 === '10.5', 'early first year is moved to match', [sc(r1), sc(r2), r2.fields.eps1]);
  ok(r2.src.some(t => /הוזזו/.test(t)), 'source list says the forecasts were moved');
  const late = numbers(); late.fy1End = '2028-09-29';
  Object.assign(late.fields, { eps1: { value: 10.5 }, eps2: { value: 11.49 }, eps3: { value: 11.95 }, eps4: null, eps5: null, ni1: { value: 149497 }, ni2: { value: 161204 }, ni3: null });
  for (const k of Object.keys(late.fields)) if (late.fields[k] == null) delete late.fields[k];
  const r3 = await run({ nums: late, ans: answers() });
  ok(r3.fields.eps2 === '10.5' && !r3.fields.eps1, 'late first year is moved back', r3.fields);
  // החיפוש השני יודע מהי השנה הראשונה
  const r4 = await run({ nums: numbers({ drop: ['eps2'] }), ans: answers() });
  ok(r4.prompts.some(p => /Find a few missing/.test(p) && /FY1 is the company's fiscal year that ends on 2027-09-25/.test(p)), 'second search is told which year is FY1');

  // 2. שיא ישן שנמוך מהשנה האחרונה
  const pk = numbers(); pk.fields.revPeak.value = 300000; pk.fields.niPeak.value = 90000;
  const r5 = await run({ nums: pk, ans: answers() });
  ok(r5.fields.revPeak === '478834' && r5.fields.niPeak === '132175', 'peak is at least the last year', [r5.fields.revPeak, r5.fields.niPeak]);

  // 3. ״לא מצאתי הודעה״ היא ראיה, לא הערכה כללית. ״אין לי נתון״ כן
  let r = await run({ nums: numbers(), ans: answers({ founderStays: { a: 'yes', sure: 'medium', why: 'המייסד ממשיך לכהן כמנכ״ל. בחיפוש לא מצאתי הודעה על עזיבתו.' }, oneTime: { a: 'no', sure: 'medium', why: 'יש חשיפה משפטית. אין לי נתון מאומת על פריטים חד־פעמיים.' } }) });
  ok(!row(r, 'עזיבת מנהל').t, 'absence of news keeps a confident yes', row(r, 'עזיבת מנהל'));
  ok(/d-border/.test(row(r, 'אירועים חד').cls) && !/אין לי נתון/.test(row(r, 'אירועים חד').t), 'no data remark: borderline and removed', row(r, 'אירועים חד'));
  ok(r.prompts.some(p => /Respect any time window/.test(p) && /10b5-1/.test(p)), 'answers prompt asks for the time window and planned sales');

  // 4. שנת כספים שמסתיימת בינואר: נקראת 2027/28, בקטע אחד
  const jan = numbers(); jan.fy1End = '2028-01-30';
  r = await run({ nums: jan, ans: answers() });
  const calc = [...r.d.querySelectorAll('#report .calc li')].map(x => x.textContent).join(' ');
  ok(/רווח צפוי למניה ב־2028\/29/.test(calc) && /מחיר יעד לתחילת 2028\/29/.test(calc), 'January fiscal year named with both years', calc.slice(0, 300));
  ok(r.src.some(t => /רווח נקי צפוי ב־2027\/28/.test(t)), 'source labels use both years too', r.src.slice(0, 20));

  // 5. ניסוח המכפיל: ממוצע הנדסי
  ok(calc.includes('ממוצע הנדסי משוקלל') || [...r.d.querySelectorAll('#report .calc li')].some(x => /ממוצע הנדסי משוקלל/.test(x.textContent)), 'multiple says it is a geometric mean');

  console.log(`v098 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
