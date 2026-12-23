// גרסה 0.9.13: נתוני דוחות שנבנו מחדש. הכנסות של בנקים, סימן לחוב בלי סעיף חוב, ריבית מול חוב ממוצע אחרי החזר,
// וחוב מהדוח כשהספק נמוך יותר לאותו תאריך
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const mg = (years, o = {}) => { w.mergeEdgar(o, { years }); return o; };
// 1. בנק: הכנסות ריבית נטו ועוד הכנסות שאינן מריבית, כשמושג ההכנסות קטן מהן בהרבה (כמו FITB)
let o = mg([2021, 2022, 2023, 2024, 2025].map(y => ({ end: `${y}-12-31`, rev: 80, nii: 5982, nonii: 3035, ni: 2522, eq: 21000 })));
ok(o._mH && o._mH.length === 5 && Math.abs(o._mH[4][1] - 9017) < 1, 'bank revenue from net interest and noninterest income: ' + JSON.stringify(o._mH && o._mH[4]));
// 2. חברה רגילה עם הכנסות לא נוגעים בהן
o = mg([2024, 2025].map(y => ({ end: `${y}-12-31`, rev: 5000, nii: 20, nonii: 5, ni: 500, eq: 3000 })));
ok(o._mH && o._mH[1][1] === 5000, 'normal company revenue unchanged');
// 3. בלי סעיף חוב, אבל עם גיוס חוב בתזרים (כמו PCAR): החוב לא ידוע ולא אפס
o = mg([{ end: '2024-12-31', rev: 28000, ni: 3000, eq: 17000 }, { end: '2025-12-31', rev: 28444, ni: 3100, eq: 18000, intExp: 10, debtEvF: 3146 }]);
ok(o.debt === undefined, 'debt evidence without a debt line → unknown: ' + o.debt);
// 4. סכום נקוב בביאורים גדול פי 2 מהחוב שנמצא (כמו CUBE): לא ידוע
o = mg([{ end: '2024-12-31', rev: 1100, ni: 400, eq: 2800 }, { end: '2025-12-31', rev: 1123, ni: 410, eq: 2800, ltdNc: 98.9, debtEvI: 2950, intExp: 5 }]);
ok(o.debt === undefined, 'face amount far above found debt → unknown: ' + o.debt);
// 5. חברה בלי סעיף חוב, ובטבלת המאזן אין חוב: חוב אפס (מ־0.9.14 אפס רק עם המאזן)
o = mg([{ end: '2024-12-31', rev: 10000, ni: 1000, eq: 5000, intExp: 4, bsDebt: 0 }, { end: '2025-12-31', rev: 11000, ni: 1100, eq: 6000, intExp: 5, bsDebt: 0 }]);
ok(o.debt === 0, 'debt-free stays 0: ' + o.debt);
// 6. החזר חוב באמצע השנה (כמו WDC): הריבית מול החוב הממוצע, והחוב ידוע
o = mg([{ end: '2025-06-27', rev: 13000, ni: 1000, eq: 5000, ltd: 4711, intExp: 300 }, { end: '2026-07-03', rev: 12919, ni: 1200, eq: 6000, ltd: 1052, intExp: 165 }]);
ok(o.debt === 1052, 'paydown: interest against average debt: ' + o.debt);
// 7. ריבית גבוהה גם מול הממוצע: עדיין לא ידוע
o = mg([{ end: '2024-12-31', rev: 3000, ni: 100, eq: 1000, ltdNc: 1024, intExp: 200 }, { end: '2025-12-31', rev: 3700, ni: 100, eq: 1000, ltdNc: 1007, intExp: 252 }]);
ok(o.debt === undefined, 'high interest even against average → unknown: ' + o.debt);
// 8. הספק משמיט חלק מהחוב לאותו תאריך (כמו CAT): החוב מהדוח
o = mg([{ end: '2024-12-31', rev: 64000, ni: 10000, eq: 19000 }, { end: '2025-12-31', rev: 67589, ni: 9000, eq: 20000, ltdNc: 30696, ltdCur: 7120, std: 5514, intExp: 1200, assets: 90000, bsDebt: 43330, bsOk: true }], { debt: 36210, _fyEndDate: '2025-12-31' });
// מגרסה 0.9.17 ההחלפה דורשת מקור תומך (כאן המאזן). בלי מקור תומך החוב של הספק נשאר (בבדיקות של 0.9.17)
ok(o.debt === 43330, 'filing debt when provider is lower for the same date: ' + o.debt);
// 9. תאריך אחר: לא נוגעים בחוב של הספק
o = mg([{ end: '2024-12-31', rev: 64000, ni: 10000, eq: 19000 }, { end: '2025-12-31', rev: 67589, ni: 9000, eq: 20000, ltdNc: 30696, ltdCur: 7120, std: 5514, intExp: 1200, assets: 90000 }], { debt: 36210, _fyEndDate: '2026-03-31' });
ok(o.debt === 36210, 'different date keeps provider debt: ' + o.debt);
// 10. הפרש קטן (פחות מ־10%): לא נוגעים
o = mg([{ end: '2024-12-31', rev: 64000, ni: 10000, eq: 19000 }, { end: '2025-12-31', rev: 67589, ni: 9000, eq: 20000, ltdNc: 30696, std: 5514, intExp: 1200, assets: 90000 }], { debt: 35000, _fyEndDate: '2025-12-31' });
ok(o.debt === 35000, 'small gap keeps provider debt: ' + o.debt);
console.log(`v0913 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
