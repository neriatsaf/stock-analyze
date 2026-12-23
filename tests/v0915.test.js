// גרסה 0.9.15: השוואת התחזית להכנסות השנתיות של אותה שנה ובדולר, חוב שכולו חכירות, סדר שנים אחרי החיפוש המשלים, וניסוחי חוב
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
w.setFiscal(12);
const E = [{ year: 2025, date: '2025-12-31', rev: 100000 }, { year: 2026, date: '2026-12-31', rev: 120000 }, { year: 2027, date: '2027-12-31', rev: 140000 }, { year: 2028, date: '2028-12-31', rev: 160000 }];
// 1. ארבעת הרבעונים האחרונים גבוהים פי 1.5 מהשנה, וההכנסות השנתיות תואמות לתחזית: התחזית נשארת
let o = { _fyEndDate: '2025-12-31' }; w.applyEstimates(o, E, 150000, 2025, null, 100000);
ok(o.revGrowth3y !== undefined && !o._revBasis, 'fast grower keeps the forecast: ' + o.revGrowth3y);
// 2. בנק: ההכנסות השנתיות רחוקות מהתחזית לאותה שנה: לא משווים
o = { _fyEndDate: '2025-12-31' }; w.applyEstimates(o, E, 150000, 2025, null, 150000);
ok(o.revGrowth3y === undefined && o._revBasis, 'annual revenue far from the same-year forecast: no forecast growth');
// 3. דוחות במטבע אחר: ההשוואה לא נעשית לפני ההמרה לדולר
o = { _fyEndDate: '2025-12-31', _cur: 'TWD' }; w.applyEstimates(o, E, 3200000, 2025, null, 3200000);
ok(!o._revBasis, 'no comparison in another currency');
// 4. חוב אצל הספק שכולו חכירות: נבדק בהרצה מלאה במקרים המומצאים (accuracy/lib/synthetic.js), כי הפונקציה פנימית
// 5. החיפוש המשלים מוסיף שנה ישנה: הרשימה ממוינת לפי שנה
const out = { history: [{ year: 2024, fiscalYearEnd: '2024-12-31', netIncome: 10 }, { year: 2025, fiscalYearEnd: '2025-12-31', netIncome: 12 }] };
w.mergeFill(out, { ticker: 'X', cashHistory: [{ year: 2021, fiscalYearEnd: '2021-12-31', netIncome: 5, equity: 1 }, { year: 2025, fiscalYearEnd: '2025-12-31', equity: 90 }] }, { keys: [], cf: true });
ok(out.history.map(h => h.year).join() === '2021,2024,2025', 'years in order after the follow-up search: ' + out.history.map(h => h.year).join());
// 6. חוב מתויג חלקי: הניסוח לא אומר שאין שורת חוב
const Y = (y, x) => Object.assign({ end: `${y}-12-31`, rev: 10000, ni: 1000, eq: 5000, opInc: 1500, cash: 500 }, x);
o = {}; w.mergeEdgar(o, { t: 'ZZ', years: [Y(2024, { ltdNc: 100, intExp: 400 }), Y(2025, { ltdNc: 100, intExp: 400 })] });
const du = (o._est || []).find(e => e[0] === 'debtUnk');
ok(du && /יש שורת חוב/.test(du[1]) && !/אין שורת חוב/.test(du[1]), 'partial tagged debt worded apart: ' + (du && du[1]));
// 7. AMP ו־KKR: מגבלת החוב של גופים מאוחדים כתובה
o = {}; w.mergeEdgar(o, { t: 'KKR', years: [Y(2024, { bsDebt: 49000, intExp: 2700 }), Y(2025, { bsDebt: 52900, intExp: 2700 })] });
ok((o._est || []).some(e => e[0] === 'debt' && /גופים מאוחדים/.test(e[1])), 'consolidated entities limit stated for KKR');
// 8. הסבר הציון: נתון חסר בבדיקה חיונית
ok(/בדיקה חיונית שחסר לה נתון/.test(w.document.getElementById('scoreHow').textContent), 'score text names a missing must-check value');
console.log(`v0915 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
