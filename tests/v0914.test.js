// גרסה 0.9.14: חוב אפס רק כשטבלת המאזן בדוח מראה שאין חוב, חוב מהמאזן כשאין סעיף מתויג, ותגמול במניות מהדוח כשהספק נותן אפס
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const mg = (years, o = {}) => { w.mergeEdgar(o, { years }); return o; };
const Y = (y, x) => Object.assign({ end: `${y}-12-31`, rev: 10000, ni: 1000, eq: 5000, opInc: 1500, cash: 500 }, x);
// 1. בלי סעיף חוב ובלי טבלת מאזן, גם עם ריבית זניחה: החוב לא ידוע, ואין תשואה על ההון עם חוב אפס
let o = mg([2021, 2022, 2023, 2024, 2025].map(y => Y(y, { intExp: 4 })));
ok(o.debt === undefined, 'no debt line and no balance sheet → unknown: ' + o.debt);
ok(!(o._roicH && o._roicH.length), 'no ROIC years from zero debt: ' + JSON.stringify(o._roicH));
// 2. בלי סעיף חוב, ובמאזן אין חוב: אפס, עם תשואה על ההון
o = mg([2021, 2022, 2023, 2024, 2025].map(y => Y(y, { intExp: 4, bsDebt: 0 })));
ok(o.debt === 0, 'balance sheet shows no debt → 0: ' + o.debt);
ok(o._roicH && o._roicH.length === 5, 'ROIC from all five years: ' + JSON.stringify(o._roicH));
// 3. בלי סעיף חוב, ובמאזן יש חוב: החוב מהמאזן
o = mg([2024, 2025].map(y => Y(y, { intExp: 60, bsDebt: 1200 })));
ok(o.debt === 1200, 'debt from the balance sheet table: ' + o.debt);
// 4. רק בשנתיים האחרונות יש טבלת מאזן: שלוש השנים הקודמות לא נכנסות, ויש הערה
o = mg([2021, 2022, 2023].map(y => Y(y, { intExp: 4 })).concat([2024, 2025].map(y => Y(y, { intExp: 4, bsDebt: 0 }))));
ok(o._roicH && o._roicH.length === 2, 'only the years with a known debt: ' + JSON.stringify(o._roicH));
ok((o._est || []).some(e => e[0] === 'roic' && /3 שנים לא נכנסו/.test(e[1])), 'note says three years were left out: ' + JSON.stringify(o._est));
// 5. סעיף חוב מתויג: לא משתנה
o = mg([2024, 2025].map(y => Y(y, { ltdNc: 800, ltdCur: 100, intExp: 40 })));
ok(o.debt === 900, 'tagged debt unchanged: ' + o.debt);
// 6. תגמול במניות: הספק נותן אפס, בדוח מאותו תאריך 334
o = mg([Y(2024, { sbc: 300, ltdNc: 800 }), Y(2025, { sbc: 334, ltdNc: 800 })], { sbcTTM: 0, _fyEndDate: '2025-12-31' });
ok(o.sbcTTM === 334, 'stock compensation from the filing when the provider gives zero: ' + o.sbcTTM);
// 7. תאריך אחר: אפס של הספק נשאר
o = mg([Y(2024, { sbc: 300, ltdNc: 800 }), Y(2025, { sbc: 334, ltdNc: 800 })], { sbcTTM: 0, _fyEndDate: '2026-06-30' });
ok(o.sbcTTM === 0, 'different date keeps the provider value: ' + o.sbcTTM);
// 8. חוב מתויג חלקי (כמו ESS): הריבית גבוהה מדי בשבילו, ובמאזן החוב מתאים לריבית: החוב מהמאזן
o = mg([Y(2024, { ltdNc: 790, intExp: 250, bsDebt: 6700, rev: 1800 }), Y(2025, { ltdNc: 784, intExp: 258, bsDebt: 6800, rev: 1887 })]);
ok(o.debt === 6800, 'partial tagged debt replaced by the balance sheet: ' + o.debt);
// 9. חוב מתויג שמתאים לריבית (כמו APO): המאזן לא מחליף אותו גם כשהוא גדול יותר
o = mg([Y(2024, { ltdNc: 13000, intExp: 600, bsDebt: 26000 }), Y(2025, { ltdNc: 13364, intExp: 618, bsDebt: 26728 })]);
ok(o.debt === 13364, 'tagged debt that fits its interest stays: ' + o.debt);
// 10. סכום נקוב בביאורים מראה שהחוב המתויג חלקי (כמו CUBE), ובמאזן החוב מתאים: החוב מהמאזן
o = mg([Y(2024, { ltdNc: 100, debtEvI: 2900, bsDebt: 3300 }), Y(2025, { ltdNc: 98.9, debtEvI: 2950, bsDebt: 3402.8 })]);
ok(o.debt === 3402.8, 'face amount shows partial debt, balance sheet used: ' + o.debt);
// 11. השנה האחרונה חסרה בדוחות (כמו דיר): התשואה על ההון של הספק נשארת
o = mg([2021, 2022, 2023, 2024].map(y => Y(y, { ltdNc: 800 })).concat([Y(2025, { ltdNc: 800, opInc: undefined })]), { _roicH: [0.1, 0.11, 0.12] });
ok(JSON.stringify(o._roicH) === '[0.1,0.11,0.12]', 'provider ROIC kept when the latest filing year is missing: ' + JSON.stringify(o._roicH));
console.log(`v0914 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
