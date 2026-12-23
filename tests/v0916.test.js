// גרסה 0.9.16: חוב חלקי מול טבלת הפירעון, אילו שנים בתשואה על ההון מהספק, ניסוחים
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const Y = (y, x) => Object.assign({ end: `${y}-11-01`, rev: 50000, ni: 5000, eq: 28000, opInc: 8000, cash: 7000, assets: 105000, ltdNc: 5503, ltdPart: 5503, ltdCur: 15102, intExp: 2849, debtMat: 39359 }, x);
const mg = years => { const o = {}; w.mergeEdgar(o, { t: 'ZZ', years }); return o; };
// 1. חוב מתויג חלקי, ובמאזן חוב שמתאים לטבלת הפירעון: החוב מהמאזן
ok(mg([Y(2025, { bsDebt: 63000 }), Y(2026, { bsDebt: 61217 })]).debt === 61217, 'partial tagged debt replaced by the balance sheet');
// 2. בלי קריאה של המאזן: החוב לא ידוע
ok(mg([Y(2025), Y(2026)]).debt === undefined, 'partial tagged debt without a balance sheet is unknown');
// 3. במאזן חוב קרוב לחוב המתויג (הטבלה כוללת כנראה עוד דברים): החוב המתויג נשאר
ok(mg([Y(2025, { ltdNc: 300, ltdPart: null, ltdCur: 70, debtMat: 486, bsDebt: 340, intExp: 22 }), Y(2026, { ltdNc: 300, ltdPart: null, ltdCur: 70, debtMat: 486, bsDebt: 340, intExp: 22 })]).debt === 370, 'tagged debt kept when the balance sheet agrees with it');
// 4. טבלת פירעון גדולה מכל ההתחייבויות: טעות בנתונים, לא נכנסת
ok(mg([Y(2025, { debtMat: 900000 }), Y(2026, { debtMat: 900000 })]).debt === 20605, 'impossible repayment table ignored');
// 5. הפרש קטן מטבלת הפירעון (פחות מ־15%): החוב המתויג נשאר
ok(mg([Y(2025, { debtMat: 23000 }), Y(2026, { debtMat: 23000 })]).debt === 20605, 'a small gap is not partial debt');
// 6. ניסוח: שאלה אחת חשובה שלא נענתה
ok(!/ואחת חשובה/.test(html), 'no "and one important" for a single question');
// 7. הסבר הציון: גם בדיקת סימן אזהרה
ok(/סימן אזהרה/.test(w.document.getElementById('scoreHow').textContent), 'score text names warning-sign checks');
console.log(`v0916 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
