// גרסה 0.9.28: צמיחה התחלתית נמוכה מהצמיחה ארוכת הטווח נכתבת כמעבר הדרגתי, והדוח המועתק בלי תווים נסתרים מלבד סימן כיוון לפני מינוס או פלוס.
const fs = require('fs'); const { JSDOM } = require('jsdom');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const BT = w.BT;
const plain = [
  ['Caterpillar Inc. (CAT): דורשת בדיקה', 'Caterpillar Inc. (CAT): דורשת בדיקה'],
  ['מחיר: $536.01 | מחיר יעד לסוף 2027: $494.20 | טווח השווי, מרע לטוב: $380 עד $610', 'מחיר: $536.01 | מחיר יעד לסוף 2027: $494.20 | טווח השווי, מרע לטוב: $380 עד $610'],
  ['- תשואה צפויה מול הנדרש: -7.8% לשנה (גבולי)', '- תשואה צפויה מול הנדרש: \u200E-7.8% לשנה (גבולי)'],
  ['- כיסוי ריבית: פי -13.1 (נכשל)', '- כיסוי ריבית: פי \u200E-13.1 (נכשל)'],
  ['מהממוצע בעבר (-153.1%), ולכן', 'מהממוצע בעבר (\u200E-153.1%), ולכן'],
  ['ההכנסות ירדו ב-20%', 'ההכנסות ירדו ב־20%'],
  ['ב־-$3.6B', 'ב־\u200E-$3.6B'],
  ['10b5-1, 5-7%, Q3-2026, 12-חודשי, 10:1, 25.10.2026', '10b5-1, 5-7%, Q3-2026, 12-חודשי, 10:1, 25.10.2026'],
  ['+25.8% ב־2026', '\u200E+25.8% ב־2026']
];
for (const [a, e] of plain) { const r = BT(a); ok(r === e, `BT ${JSON.stringify(a)} -> ${JSON.stringify(r)}`); }
for (const [a] of plain) { const hidden = (BT(a).match(/[\u2066-\u2069\u200F\u202A-\u202E]/g) || []).length; ok(hidden === 0, 'no isolates or other hidden marks: ' + a); }
// המשפט על הצמיחה שהמחיר מניח, דרך הפונקציה עצמה
const mk = g => w.eval(`implTxt({ impl: { g: ${g}, c5: ${g}, over: false } }, {})`);
const neg = mk(-0.13), low = mk(0.01), high = mk(0.15);
ok(/יתכווץ ב־13% בשנה בהתחלה, ויעבור בהדרגה לצמיחה של 2\.5% בשנה העשירית/.test(neg), 'shrinking flow moves gradually to 2.5%: ' + neg.slice(0, 140));
ok(/יצמח ב־1% בשנה בהתחלה, ויעבור בהדרגה לצמיחה של 2\.5%/.test(low), 'growth under 2.5% moves up to it: ' + low.slice(0, 140));
ok(/יצמח ב־15% בשנה בהתחלה, ויאט עד 2\.5%/.test(high), 'growth over 2.5% still slows to it: ' + high.slice(0, 140));
ok(!/ויאט עד/.test(neg) && !/ויאט עד/.test(low), 'no "slows to" when starting below the long-term rate');
ok(/נע לפי תחזית הרווח, ואחר כך עובר לצמיחה של/.test(html) && !/צומח לפי תחזית הרווח ואז דועך/.test(html), 'cash-flow line does not say it grows when the forecast may fall');
console.log(`v0928 tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
