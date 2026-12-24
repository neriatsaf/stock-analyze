// גרסה 0.9.24: סדר תווים בעברית (מספר עם אותיות צמודות וטווח כקטע אחד), שורת חוב לא ידוע כשהמזומן ידוע, וסכומים בטריליונים
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const E = c => w.eval(c);
// 1. קטעים משמאל לימין: כל אחד שלם, ובלי לפגוע במספר שלילי ובתאריכים
const chunks = s => [...E(`B(${JSON.stringify(s)})`).matchAll(/<bdi dir="ltr" class="num">([^<]*)<\/bdi>/g)].map(m => m[1].replace(/&amp;/g, '&'));
for (const [s, want] of [['מכירות במסגרת תוכניות 10b5-1 מתוכננות', ['10b5-1']], ['חברת 3M', ['3M']], ['רשת 5G', ['5G']], ['בדוח 10-K האחרון', ['10-K']], ['הכנסות $3.5B בשנה', ['$3.5B']], ['צמיחה של 5-7% בשנה', ['5-7%']],
  ['ירידה של -12.5%', ['-12.5%']], ['הפסד -$3.6B', ['-$3.6B']], ['ב־2026-06-30', ['2026-06-30']], ['ב־25.10.2026', ['25.10.2026']], ['פי 1.5 ומעלה', ['1.5']], ['בין 2021 ל־2024', ['2021', '2024']], ['ציון 96 · גבוה ב־115%', ['96', '115%']]])
  ok(JSON.stringify(chunks(s)) === JSON.stringify(want), `one left-to-right chunk: ${s} -> ${JSON.stringify(chunks(s))}`);
// 2. דוח שנתי ישן מדי, הספק בלי חוב אבל עם מזומן: השורה מדברת רק על החוב
const Y0 = new Date().getFullYear() - 3;
const yrs = [0, 1].map(i => ({ end: `${Y0 + i}-07-31`, filed: `${Y0 + i}-09-20`, form: '10-K', rev: 30000, ni: 1800, opInc: 2600, ltd: 4100, ltdNc: 3700, ltdCur: 400, cash: 600, eq: 5800, bsDebt: 4100, bsOk: true }));
const run = o => { w.mergeEdgar(o, { t: 'ZZ', years: yrs }); return (o._est || []).find(e => e[0] === 'debtUnk'); };
const a = run({ cash: 557 }), b = run({});
ok(a && /^החוב לא ידוע/.test(a[1]) && !/מזומן/.test(a[1]), 'known cash: the note is about the debt only: ' + (a && a[1]));
ok(b && /החוב והמזומן לא ידועים/.test(b[1]), 'no cash either: the note names both: ' + (b && b[1]));
// 3. סכומים: מעל אלף מיליארד בטריליונים
const ttl = v => (E(`colsSVG([{ y: '2029', rev: ${v}, ni: null }], 340)`).match(/<title>2029 הכנסות: ([^<]+)<\/title>/) || [])[1];
const am = [1100000, 999999, 999400, -3600, 630].map(ttl);
ok(JSON.stringify(am) === JSON.stringify(['$1.1T', '$1T', '$999B', '-$3.6B', '$630M']), 'amounts in trillions above a thousand billion: ' + JSON.stringify(am));
console.log(`v0924 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
