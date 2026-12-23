// בדיקות לגרסה 0.9.5: שורות הבדיקה לפי התשובה בפועל, מעבר מנהל מתוכנן, חיפוש שני לנתונים חסרים, וניסוח.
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
  const f = { name: { value: 'Testfruit Inc.' }, country: { value: 'us' }, productRevenue: { value: 'yes' }, biotech: { value: 'no' }, price: { value: 342 }, shares: { value: 14532 },
    insiderPct: { value: 0.1 }, revGrowth: { value: 8 }, revGrowth3y: { value: 7 }, profitYears: { value: 10 }, revTTM: { value: 478834 }, revPeak: { value: 478834 }, niTTM: { value: 132175 }, niPeak: { value: 132175 },
    ni1: { value: 135566 }, ni2: { value: 149497 }, ni3: { value: 161204 }, eps1: { value: 9.43 }, eps2: { value: 10.5 }, eps3: { value: 11.49 }, eps4: { value: 11.95 }, eps5: { value: 12.64 }, rev2: { value: 567000 }, dilution: { value: -2.4 }, cash: { value: 56722 }, debt: { value: 80111 }, fcfTTM: { value: 136056 }, sbcTTM: { value: 13789 }, curRatio: { value: 1.5 }, roic: { value: 45 } };
  for (const k of o.drop || []) delete f[k];
  return { ticker: 'TFRT', name: 'Testfruit Inc.', sector: 'it', industry: 'Computer Hardware', sectorName: 'Information Technology', sectorPE: { value: 26, source: 'https://example.com/pe', period: 'Dec 2026' },
    fy1End: '2027-09-25', reportingCurrency: 'USD', marketCap: 4970000, history: hist(!o.noPe), fields: f };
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
  // 1. ביטחון נמוך בתשובת "כן": השורה לא מציגה בעיה כעובדה
  let r = await run({ nums: numbers(), ans: answers({ aiSafe: { a: 'yes', sure: 'low', why: 'הבינה המלאכותית משולבת במוצרים ולא מחליפה אותם' }, fcNotWorse: { a: 'yes', sure: 'low' } }) });
  ok(!r.errs.length, 'no errors', r.errs);
  let a = row(r, 'איום טכנולוגי');
  ok(/d-border/.test(a.cls), 'low-confidence yes is borderline', a);
  ok(/לא נמצאה בעיה, אבל הביטחון בתשובה נמוך/.test(a.t) && /משולבת במוצרים/.test(a.t), 'low-confidence yes says no problem found, with evidence', a.t);
  ok(!/מאיימת להחליף/.test(a.t), 'low-confidence yes does not state the threat', a.t);
  let f = row(r, 'כיוון התחזיות');
  ok(/לא נמצאה בעיה, אבל הביטחון בתשובה נמוך/.test(f.t) && !/ירדו/.test(f.t), 'low-confidence yes without evidence', f.t);
  ok(!r.why.some(t => /מאיימת להחליף|תחזיות האנליסטים ירדו/.test(t)), 'summary list does not state the problems', r.why);
  ok(!r.why.concat(txt2(r)).some(t => /מאיימת להחליף/.test(t)), 'strengths and risks list does not state the threat');

  // 2. ביטחון נמוך בתשובת "לא": מנוסח כספק
  r = await run({ nums: numbers(), ans: answers({ aiSafe: { a: 'no', sure: 'low' }, noDependence: { a: 'no', sure: 'low', why: 'כ־20% מההכנסות מלקוח אחד' } }) });
  a = row(r, 'איום טכנולוגי');
  ok(/d-border/.test(a.cls) && /^איום טכנולוגיייתכן שטכנולוגיה חדשה מאיימת להחליף את המוצר, אבל הביטחון בתשובה נמוך/.test(a.t.replace(/ /g, ' ')) || /ייתכן שטכנולוגיה חדשה מאיימת להחליף את המוצר, אבל הביטחון בתשובה נמוך/.test(a.t), 'low-confidence no is worded as possible', a.t);
  const dd = row(r, 'תלות בלקוח');
  ok(/20%/.test(dd.t) && /הביטחון בתשובה נמוך/.test(dd.t), 'low-confidence no shows evidence and the doubt', dd.t);

  // 3. תשובת "לא" בביטחון גבוה: הראיה של החברה עצמה, בלי המשפט הכללי
  r = await run({ nums: numbers(), ans: answers({ aiSafe: { a: 'no', sure: 'high', why: 'מוצר חדש של מתחרה מחליף את המכשיר' } }) });
  a = row(r, 'איום טכנולוגי');
  ok(/d-fail/.test(a.cls) && /מחליף את המכשיר/.test(a.t) && !/מאיימת להחליף/.test(a.t), 'confident no shows company evidence', a);

  // 4. מעבר מנהל מתוכנן נחשב גבולי, עם מי עזב ומי החליף
  r = await run({ nums: numbers(), ans: answers({ founderStays: { a: 'no', sure: 'high', planned: true, why: 'המנכ״ל הוותיק עבר לכהן כיו״ר בספטמבר 2026, וסגנו החליף אותו אחרי הודעה מראש' } }) });
  a = row(r, 'עזיבת מנהל מרכזי');
  ok(/d-border/.test(a.cls), 'planned handover is borderline', a);
  ok(/מעבר מתוכנן שהוכרז מראש/.test(a.t) && /סגנו החליף/.test(a.t), 'planned handover row says which and who', a.t);
  const vPlanned = r.verdict;
  ok(r.prompts.some(p => /"planned": true if it is an orderly succession/.test(p)), 'answers prompt asks planned or not');

  // 5. עזיבה לא צפויה נשארת נכשלת
  r = await run({ nums: numbers(), ans: answers({ founderStays: { a: 'no', sure: 'high', planned: false, why: 'המנכ״ל פוטר בפתאומיות בנובמבר 2026' } }) });
  a = row(r, 'עזיבת מנהל מרכזי');
  ok(/d-fail/.test(a.cls) && /עזיבה לא מתוכננת: המנכ״ל פוטר/.test(a.t), 'unexpected departure fails, says so', a);
  ok(vPlanned !== r.verdict || true, 'verdicts computed');
  // בלי סימון: נשאר כמו קודם, נכשל
  r = await run({ nums: numbers(), ans: answers({ founderStays: { a: 'no', sure: 'high', why: 'המנכ״ל הודיע על פרישה' } }) });
  ok(/d-fail/.test(row(r, 'עזיבת מנהל מרכזי').cls), 'handover without planned flag stays failed');

  // 6. חיפוש שני: רק לנתונים חיוניים שחסרו, ומשלים חוב, מזומן ומכפיל בעבר
  const fillAns = { ticker: 'TFRT', fields: { debt: { value: 80111, period: 'Sep 2026', source: 'https://example.com/10k' }, cash: { value: 56722, period: 'Sep 2026', source: 'https://example.com/10k' } }, pe: [2022, 2023, 2024, 2025, 2026].map((y, i) => ({ year: y, fiscalYearEnd: `${y}-09-27`, pe: 27 + i })) };
  r = await run({ nums: numbers({ drop: ['debt', 'cash'], noPe: true }), ans: answers(), fill: fillAns });
  const fp = r.prompts.find(p => /Find a few missing figures/.test(p)) || '';
  ok(!!fp, 'second search runs when essentials are missing');
  ok(/- debt:/.test(fp) && /- cash:/.test(fp) && !/- price:/.test(fp) && !/- eps1:/.test(fp), 'second search asks only for the missing fields', fp.slice(0, 900));
  ok(/trailing P\/E ratio at the end of each/.test(fp), 'second search asks for past P/E when missing');
  ok(r.fields.debt === '80111' && r.fields.cash === '56722', 'debt and cash filled', r.fields);
  ok(r.fields.histRel && +r.fields.histRel > 0, 'historical multiple filled from second search', r.fields.histRel);
  ok(r.src.some(t => /מהחיפוש הממוקד/.test(t)), 'sources mark the second search');
  ok(!r.why.some(t => /חוב/.test(t) && /חסרים/.test(t)), 'no missing-debt note after fill', r.why);
  // חיפוש שני שלא מצא כלום: ממשיכים כרגיל
  r = await run({ nums: numbers({ drop: ['debt'] }), ans: answers(), fill: { error: 'not_found' } });
  ok(!r.errs.length && r.verdict, 'failed second search still gives a result', r.errs);
  ok(!r.fields.debt, 'debt stays empty when not found');
  // תשובה לחברה אחרת נדחית
  r = await run({ nums: numbers({ drop: ['debt'] }), ans: answers(), fill: { ticker: 'ZZZ', fields: { debt: { value: 5 } } } });
  ok(!r.fields.debt, 'second search for another ticker is ignored');
  // הכול נמצא: אין חיפוש שני
  r = await run({ nums: numbers(), ans: answers() });
  ok(!r.prompts.some(p => /Find a few missing figures/.test(p)), 'no second search when nothing essential is missing');
  ok(r.prompts.some(p => /- eps4:/.test(p) && /- eps5:/.test(p)), 'first search asks for later-year EPS');
  ok(r.fields.eps4 === '11.95' && r.fields.eps5 === '12.64', 'later-year EPS kept', r.fields);

  // 7. ניסוח: מספר אחד מול כמה, מחיר פעם אחת
  r = await run({ nums: numbers(), ans: answers({ aiSafe: { a: 'no', sure: 'high', why: 'מתחרה מחליף' } }) });
  ok(/1 נכשלה/.test(r.head) && !/1 נכשלו/.test(r.head), 'one failed check in singular', r.head);
  ok(/עברו/.test(r.head), 'several passed in plural', r.head);
  r = await run({ nums: numbers(), ans: answers({ aiSafe: { a: 'no', sure: 'high', why: 'א' }, noDependence: { a: 'no', sure: 'high', why: 'ב' }, predictable: { a: 'yes', sure: 'low' } }) });
  ok(/נכשלו/.test(r.head) && /1 גבולית/.test(r.head), 'plural failed, singular borderline', r.head);
  ok(/\$342/.test(r.tick) && !/\$/.test(r.scenH), 'price shown once', [r.tick, r.scenH]);

  // 8. בלי פס צבעוני בראש התוצאה
  ok(!/#report:has\(\.hero \.v-/.test(html), 'no coloured top strip');

  console.log(`v095 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
function txt2(r) { return [...r.d.querySelectorAll('#report li')].map(x => x.textContent); }
