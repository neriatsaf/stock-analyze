// בדיקות לגרסה 0.9.7: תשובה לפי הסף שבשאלה, תשובה בלי מקור, כיוון טקסט, ומשפט על תחזיות גבוהות.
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
  // 1. תשובה לפי הסף: לקוח אחד מעל כ־20%. הראיה קובעת, לא ה״כן״ או ה״לא״ שנכתבו
  let r = await run({ nums: numbers(), ans: answers({ noDependence: { a: 'no', sure: 'high', maxCustomerPct: 14, why: 'שלושה לקוחות היוו 14%, 11% ו־11% מההכנסות' } }) });
  ok(!r.errs.length, 'no errors', r.errs);
  ok(!row(r, 'תלות בלקוח').t, 'no single customer over 20%: check passes', row(r, 'תלות בלקוח'));
  r = await run({ nums: numbers(), ans: answers({ noDependence: { a: 'yes', sure: 'high', maxCustomerPct: 35, why: 'לקוח אחד היווה 35% מההכנסות' } }) });
  ok(/d-fail|d-border/.test(row(r, 'תלות בלקוח').cls) && /35%/.test(row(r, 'תלות בלקוח').t), 'one customer at 35%: check fails', row(r, 'תלות בלקוח'));
  ok(r.prompts.some(p => /maxCustomerPct/.test(p) && /including any threshold/.test(p) && /never about yourself/.test(p)), 'answers prompt asks to follow the threshold and stay neutral');

  // 2. תשובה בלי מקור ספציפי, או עם משפט על החיפוש עצמו: ביטחון נמוך, כלומר גבולית
  r = await run({ nums: numbers(), ans: answers({ aiSafe: { a: 'no', sure: 'medium', why: 'מתחרות מפתחות שבבים משלהן. אלה הערכות כלליות שלי ולא נתון ספציפי מהחיפוש.' } }) });
  let a = row(r, 'איום טכנולוגי');
  ok(/d-border/.test(a.cls) && /מתחרות מפתחות שבבים/.test(a.t) && !/הערכות כלליות שלי/.test(a.t) && /הביטחון בתשובה נמוך/.test(a.t), 'self remark: borderline, remark removed', a);
  r = await run({ nums: numbers(), ans: answers({ aiSafe: { a: 'no', sure: 'high', source: '', why: 'מתחרה חדש מחליף את המוצר' } }) });
  ok(/d-border/.test(row(r, 'איום טכנולוגי').cls), 'no source: borderline, not failed', row(r, 'איום טכנולוגי'));
  ok(r.src.some(t => /בלי מקור ספציפי/.test(t)), 'sources say there was no specific source');
  r = await run({ nums: numbers(), ans: answers({ aiSafe: { a: 'no', sure: 'high', why: 'מתחרה חדש מחליף את המוצר' } }) });
  ok(/d-fail/.test(row(r, 'איום טכנולוגי').cls), 'confident answer with a source still fails');

  // 3. כיוון טקסט: תאריך בקטע אחד, ונקודה אחרי שם באנגלית נשארת בצד של המשפט
  r = await run({ nums: numbers(), ans: answers({ noDependence: { a: 'no', sure: 'high', maxCustomerPct: 30, why: 'ברבעון שהסתיים ב־25.10.2026 לקוח אחד של NVIDIA היווה 30%. ב־2026-10-25 זה אושר.' } }) });
  const vh = (r.d.querySelector('#report .checks .ckl') || { innerHTML: '' }).innerHTML;
  ok(/<bdi dir="ltr" class="num">25\.10\.2026<\/bdi>/.test(vh) && /<bdi dir="ltr" class="num">2026-10-25<\/bdi>/.test(vh), 'dates kept in one piece', vh.slice(0, 400));
  ok(/<bdi dir="ltr" class="num">NVIDIA<\/bdi>/.test(vh) && !/NVIDIA\.<\/bdi>/.test(vh), 'full stop stays outside the English name');

  // 4. שווי רחוק מעל המחיר ומעל יעד האנליסטים: משפט קצר שהשווי נשען על תחזיות גבוהות
  r = await run({ nums: cheap(70), ans: answers() });
  ok(r.why.some(t => /השווי נשען על תחזית רווח גבוהה מאוד/.test(t) && /\$70/.test(t)), 'note when value is far above price and analyst target', r.why);
  r = await run({ nums: cheap(400), ans: answers() });
  ok(!r.why.some(t => /נשען על תחזית/.test(t)), 'no note when analysts are close to the value', r.why);
  r = await run({ nums: numbers({ an: 90 }), ans: answers() });
  ok(!r.why.some(t => /נשען על תחזית/.test(t)), 'no note when value is below the price', r.why);

  // 5. ניתוח שנשמר לפני התיקון: התאריך והנקודה מתוקנים בתצוגה
  const old = '<div class="hero"><span class="verdict">גבולית</span></div><ul class="ckl"><li>ב־<bdi dir="ltr" class="num">25.10</bdi>.<bdi dir="ltr" class="num">2026</bdi> של <bdi dir="ltr" class="num">NVIDIA.</bdi> אלה</li></ul>';
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) { w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {}; w.fetch = async () => ({ ok: false, json: async () => ({}) });
    w.localStorage.setItem('sa4.personal', JSON.stringify({ v: 1, items: { NVDA: { t: 'NVDA', name: 'NVIDIA', watch: false, hist: [{ at: '2026-12-22T06:00:00Z', verdict: 'גבולית', full: 'NVDA_x', ver: '0.9.6' }] } } }));
    w.localStorage.setItem('sa4.full.NVDA_x', JSON.stringify({ v: 1, html: old, src: '' })); } });
  await wait(200); const d2 = dom.window.document;
  d2.querySelector('#sapMore [data-sap="history"]').click(); await wait(30); d2.querySelector('#sapHist [data-sap="open"]').click(); await wait(60);
  const sh = d2.getElementById('report').innerHTML;
  ok(/<bdi dir="ltr" class="num">25\.10\.2026<\/bdi>/.test(sh) && /<bdi dir="ltr" class="num">NVIDIA<\/bdi>\./.test(sh), 'saved runs get the direction fix', sh);

  console.log(`v097 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
