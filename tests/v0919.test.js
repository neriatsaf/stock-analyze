// גרסה 0.9.19: בנק לפי קוד הענף ולא לפי תג של הכנסות ריבית, מאזן בלי חוב ובלי ריבית (חכירות בלבד), טבלת פירעון ששווה לחוב בלי החכירות,
// חוב קצר קטן שנשאר (אנטרג׳י), חוב קצר שכבר בתוך החלק השוטף (IFF 2021), וההסבר על זמן הקריאה של המאזן
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const B = { form: '10-K', rev: 20000, ni: 1500, opInc: 2500, cash: 300, assets: 100000, eq: 30000 };
// השנים יחסית להיום: מ־0.9.21 דוח שנתי בן יותר מ־470 יום לא נותן חוב של היום
const Y0 = new Date().getFullYear() - 1;
const mg = (ys, sic, o = {}) => { w.mergeEdgar(o, { t: 'ZZ', sic, years: ys.map((y, i) => Object.assign({ end: `${Y0 + i}-12-31`, filed: `${Y0 + 1 + i}-02-20` }, B, y)) }); return o; };
const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 0.01 * Math.max(b, 1);
// 1. חברת ברוקרים עם הכנסות ריבית נטו (שוואב): המאזן נקרא כמו בכל חברה
const sch = { ltd: 22199, std: 1900, debtMat: 22237, curM: 4124, bsDebt: 30962, bsOk: true, bsCur: true, bsCurAmt: 6913, intExp: 3754, assets: 490995, eq: 49425, nii: 11750 };
ok(near(mg([sch], 6211).debt, 30962), 'broker with net interest income uses the balance sheet: ' + mg([sch], 6211).debt);
// 2. בנק לפי קוד הענף: החוב לא נקבע מהמאזן (בבנק בדיקת החוב לא חלה ממילא)
ok(!near(mg([sch], 6021).debt, 30962), 'bank by industry code keeps the old handling');
// 3. בלי קוד ענף: לפי התג, כמו קודם
ok(!near(mg([sch], undefined).debt, 30962), 'no industry code: net interest income still marks a bank');
// 4. מאזן שלם בלי חוב ובלי הוצאות ריבית, ותגים של חכירות (ווטסקו): אין חוב
ok(mg([{ ltd: 361.6, ltdCur: 117.2, bsDebt: 0, bsOk: true, bsCurAmt: 0 }], 5070).debt === 0, 'no debt rows and no interest: zero debt');
// 5. אותו דבר עם מסגרת אשראי קטנה: החוב הוא המסגרת
ok(near(mg([{ ltd: 243.5, ltdCur: 90.6, std: 56.4, bsDebt: 56.4, bsOk: true, bsCur: true, bsCurAmt: 56.4 }], 5070).debt, 56.4), 'credit line only: debt from the balance sheet');
// 6. טבלת הפירעון שווה לחוב לטווח ארוך המתויג, והחלקים כוללים חכירות לפי המאזן (קייסיז): החוב בלי החכירות
ok(near(mg([{ ltd: 2320.9, ltdNc: 2330.2, ltdCur: 101.4, debtMat: 2320.9, curM: 90.5, bsDebt: 101.4, bsCur: true, bsCurAmt: 101.4, bsLease: true, intExp: 96.6 }], 5500).debt, 2320.9), 'repayment table equal to the debt tag removes leases');
// 7. חוב קצר קטן מול חוב גדול (אנטרג׳י): נשאר
ok(near(mg([{ ltd: 30277.2, ltdNc: 27902, ltdCur: 2375.1, std: 657.8, intExp: 1336.7 }], 4911).debt, 30935), 'small short-term debt kept: ' + mg([{ ltd: 30277.2, ltdNc: 27902, ltdCur: 2375.1, std: 657.8, intExp: 1336.7 }], 4911).debt);
// 8. חוב קצר שכבר בתוך החלק השוטף, לפי סך החוב המתויג והפירעון של השנה הקרובה (IFF 2021)
ok(near(mg([{ ltd: 10971, ltdNc: 10768, ltdCur: 632, std: 324, debtTot: 11400, curM: 300, intExp: 289 }], 2860).debt, 11400), 'short-term debt inside the current portion');
// 9. ההסבר על זמן הקריאה של המאזן
ok(/פעם בשבוע/.test(html) && !/תוך יום או יומיים מהגשת הדוח/.test(html), 'reading-time note matches the weekly refresh');
console.log(`v0919 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
