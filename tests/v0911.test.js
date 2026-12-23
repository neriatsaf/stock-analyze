// גרסה 0.9.11: תיקונים מהבדיקה החיצונית (אנטיגרביטי) אחרי אימות מול הנתונים: קנה מידה של מספר מניות,
// פיצול עם החלפת יחידה, מיזוג שנראה כמו פיצול, וחוב חלקי
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const near = (a, b, t = 0.01) => a != null && Math.abs(a - b) <= t * Math.abs(b);
const SA = ys => w.splitAdjust(ys);
// 1. מספר מניות באלפים בלי רווח למניה (כמו COP 2018): לפי השנה הסמוכה ולא מיליון פעם פחות
let a = SA([{ end: '2018-12-31', ni: 6257, shF: 1175538 }, { end: '2019-12-31', ni: 7189, shF: 1108000000, epsF: 6.4 }]);
ok(near(a[0].shA, 1175.5), 'thousands without EPS: ' + a[0].shA);
// 2. מספר מניות מוגדל פי אלף בדוח (כמו FRHC): חלוקה במיליארד
a = SA([{ end: '2023-03-31', ni: 206, shF: 59504810000000, epsF: 3.45 }, { end: '2024-03-31', ni: 376, shF: 59400000, epsF: 6.33 }]);
ok(near(a[0].shA, 59.5), 'over-scaled shares: ' + a[0].shA);
// 3. פיצול 2:1 יחד עם מעבר מאלפים ליחידות (כמו OKE 2011)
a = SA([{ end: '2011-12-31', ni: 360, shF: 107249, epsF: 3.36, shR: 214498000, epsR: 1.68 }, { end: '2012-12-31', ni: 360, shF: 210710000, epsF: 1.71 }]);
ok(near(a[0].shA, 214.5) && near(a[0].epsA, 1.68), 'split with unit switch: ' + a[0].shA + ' ' + a[0].epsA);
// 4. מיזוג ששינה את מספר המניות, והרווח למניה זז בכיוון ההפוך (כמו ECHO 2022): לא פיצול
a = SA([{ end: '2021-12-31', ni: 73, shF: 89941000, epsF: 0.81 }, { end: '2022-12-31', ni: 177, shF: 84123000, epsF: 2.1, shR: 307733000, epsR: 8.05 }, { end: '2023-12-31', ni: -1700, shF: 270842000, epsF: -6.28 }]);
ok(near(a[0].epsA, 0.81) && near(a[1].epsA, 2.1), 'merger restatement is not a split: ' + a[0].epsA + ' ' + a[1].epsA);
// 5. בלי מספר מניות מתוקן: יחס רווח למניה שאינו יחס פיצול (כמו DRS 2020) לא נחשב פיצול
a = SA([{ end: '2020-12-31', ni: 124, shF: 210000000, epsF: 0.59, epsR: 0.40 }, { end: '2021-12-31', ni: 222, shF: 210000000, epsF: 1.06 }]);
ok(near(a[0].shA, 210) && near(a[0].epsA, 0.59), 'EPS restatement without share data: ' + a[0].shA + ' ' + a[0].epsA);
// 6. אבל פיצול 3:2 אמיתי בלי מספר מניות מתוקן עדיין מזוהה
a = SA([{ end: '2020-12-31', ni: 150, shF: 100000000, epsF: 1.5, epsR: 1.0 }, { end: '2021-12-31', ni: 165, shF: 150000000, epsF: 1.1 }]);
ok(near(a[0].shA, 150) && near(a[0].epsA, 1.0), 'real 3:2 split without share data: ' + a[0].shA + ' ' + a[0].epsA);
// 7. פיצול גדול בלי רווח למניה תואם (כמו ALLY 310:1): השנה הסמוכה לא מטעה את קנה המידה
a = SA([{ end: '2013-12-31', ni: 361, shF: 1355375, epsF: -509, shR: 420166188, epsR: -1.64 }, { end: '2014-12-31', ni: 1150, shF: 481933811, epsF: 1.83 }]);
ok(near(a[0].shA, 420.2), 'big split, neighbour year not used: ' + a[0].shA);
// חוב
const md = last => { const o = {}; w.mergeEdgar(o, { years: [{ end: '2024-12-31', rev: last.rev, ni: 100, eq: 1000 }, { end: '2025-12-31', ni: 100, eq: 1000, ...last }] }); return o.debt; };
// 8. סך חוב שמדווח כסכום אחד (debtTot) לא נבלע במושג חלקי (כמו MAR)
ok(md({ ltd: 23, ltdCur: 1209, debtTot: 16204, intExp: 809, rev: 26186 }) === 16204, 'total debt used');
ok(md({ ltdNc: 500, ltdCur: 50, std: 100, intExp: 30, rev: 5000 }) === 650, 'parts unchanged without total');
// 9. בלי הסכום הכולל, מושג חלקי עם ריבית גבוהה נשאר לא ידוע
ok(md({ ltd: 23, ltdCur: 1209, intExp: 809, rev: 26186 }) === undefined, 'partial debt stays unknown');
ok(md({ ltdCur: 5, ltdNc: 3000, rev: 14799 }) === 3005, 'with long-term part it is known');
// 10. בלי מושגי חוב, עם ריבית זניחה בדוח: חוב אפס. בלי ריבית בדוח (כמו GM): חסר
let o = {}; w.mergeEdgar(o, { years: [{ end: '2024-12-31', rev: 10000, ni: 1000, intExp: 5, eq: 5000 }, { end: '2025-12-31', rev: 11000, ni: 1100, intExp: 6, eq: 6000 }] });
// מ־0.9.14: בלי מושג חוב ובלי טבלת מאזן החוב לא ידוע, גם עם ריבית זניחה (אפס רק לפי המאזן, ראו v0914)
ok(o.debt === undefined, 'no debt tags and no balance sheet → unknown, not 0: ' + o.debt);
o = {}; w.mergeEdgar(o, { years: [{ end: '2024-12-31', rev: 180000, ni: 6000, eq: 60000 }, { end: '2025-12-31', rev: 185000, ni: 6000, eq: 63000 }] });
ok(o.debt === undefined, 'no debt tags and no interest → missing: ' + o.debt);
o = {}; w.mergeEdgar(o, { years: [{ end: '2025-01-03', rev: 14000, ni: 900, ltdCur: 383, eq: 7000 }, { end: '2026-01-03', rev: 14799, ni: 900, ltdCur: 5, eq: 7200 }] });
ok(o.debt === undefined, 'current-only, no interest → missing: ' + o.debt);
console.log(`v0911 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
