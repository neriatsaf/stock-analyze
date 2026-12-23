// גרסה 0.9.17: החוב מהדוחות נבדק מול המאזן, סך החוב וטבלת הפירעון; החלפת החוב של הספק רק עם מקור תומך; ניסוח שורת המקור
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const B = { form: '10-K', filed: '2026-02-20', rev: 20000, ni: 1500, opInc: 2500, cash: 300, assets: 30000, eq: 12000 };
const mg = (y, o = {}) => { w.mergeEdgar(o, { t: 'ZZ', years: [Object.assign({ end: '2025-12-31' }, B, y)] }); return o; };
const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 0.01 * b;
// 1. חוב קצר שווה לחלק השוטף: לא נספר פעמיים
ok(near(mg({ ltd: 3328, ltdNc: 2621.3, ltdCur: 706.7, std: 706.7 }).debt, 3328), 'short debt equal to the current part counted once');
// 2. החלק השוטף כבר בתוך סך החוב המתויג
ok(near(mg({ ltdNc: 9078.3, ltdCur: 1625, debtTot: 9125, debtMat: 9125 }).debt, 9078.3), 'current part already inside the total tag');
// 3. החלק השוטף מטבלת הפירעון (הפירעון בשנה הקרובה) כבר בתוך החוב, לפי טבלת הפירעון
ok(near(mg({ ltdNc: 6016.9, ltdCur: 1940, curM: 1940, debtMat: 6040 }).debt, 6016.9), 'next-year repayment not added on top of the total');
// 4. בלי הוכחה שזה אותו סעיף: החלק השוטף נשאר
ok(near(mg({ ltd: 399.1, ltdNc: 399.1, ltdCur: 120, debtMat: 400 }).debt, 519.1), 'current part kept when only the repayment table disagrees');
// 5. החלק השוטף נשאר בחוץ, וטבלת הפירעון מראה אותו
ok(near(mg({ ltd: 34288, ltdCur: 3412, std: 204, debtMat: 37777, assets: 171079, eq: 65245 }).debt, 37904), 'current part left out is added back');
// 6. מאזן שנקרא ומסתכם, גבוה מהתגים: החוב מהמאזן
ok(near(mg({ ltdNc: 16194.4, ltdPart: 869.1, bsDebt: 18402.1, bsOk: true, intExp: 437.9, assets: 49410.5, eq: 22925.7 }).debt, 18402.1), 'balance sheet above the tags is used');
// 7. מאזן שנקרא ומסתכם, נמוך מכל צירוף, ושום מקור לא תומך בתגים: החוב לא ידוע
ok(mg({ ltd: 5000, ltdCur: 400, bsDebt: 2000, bsOk: true, intExp: 250 }).debt === undefined, 'balance sheet below every combination: unknown');
// 8. החוב של הספק מוחלף בחוב מהדוח רק כשמקור תומך
ok(mg({ ltd: 6500, intExp: 300 }, { debt: 5000, _fyEndDate: '2025-12-31' }).debt === 5000, 'provider debt kept when nothing supports the filing');
ok(near(mg({ ltd: 6500, intExp: 300, debtMat: 6480 }, { debt: 5000, _fyEndDate: '2025-12-31' }).debt, 6500), 'provider debt replaced when the repayment table supports the filing');
// 9. ניסוח שורת המקור של התשואה על ההון: ״מהספק״ ולא ״מ־הספק״
ok(!/מ־\$\{src\}/.test(html) && /roicNote\(o, fresh \?/.test(html), 'return-on-capital source line wording');
console.log(`v0917 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
