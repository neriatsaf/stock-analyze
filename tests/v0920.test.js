// גרסה 0.9.20: מקרים קבועים מהבדיקה החוזרת של 0.9.19. חוב קצר בלי תג של חלק שוטף לא נספר פעמיים (גאלאגר 2025),
// וקודי אשראי ומשכנתאות (6100 עד 6199) הם בנק רק עם הכנסות ריבית נטו (אפירם 2024, קוינבייס 2022)
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const B = { form: '10-K', rev: 20000, ni: 1500, opInc: 2500, cash: 300 };
const mg = (y, sic) => { const o = {}; w.mergeEdgar(o, { t: 'ZZ', sic, years: [Object.assign({ end: '2025-12-31', filed: '2026-02-20' }, B, y)] }); return o.debt; };
const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 0.01 * Math.max(b, 1);
const ajg = { ltd: 12873, ltdNc: 12104, std: 640, debtTot: 12970, intExp: 639, assets: 70665, eq: 23321 };
ok(near(mg(ajg, 6411), 12970), 'Gallagher 2025: ' + mg(ajg, 6411));
const afrm = { ltd: 1836.9, ltdNc: 3236.9, debtMat: 1851.6, curM: 328.9, bsDebt: 6415.2, bsOk: true, bsCurAmt: 0, intExp: 344.3, assets: 9519.6, eq: 2732 };
ok(near(mg(afrm, 6141), 6415.2), 'Affirm 2024: ' + mg(afrm, 6141));
const coin = { ltd: 3393.4, ltdNc: 3393.4, std: 20.5, bsDebt: 3544.9, bsOk: true, bsCurAmt: 0, intExp: 88.9, assets: 89724.9, eq: 5454.6 };
ok(near(mg(coin, 6199), 3544.9), 'Coinbase 2022: ' + mg(coin, 6199));
// אותו קוד אשראי עם הכנסות ריבית נטו: עדיין בנק (בלי מאזן)
ok(!near(mg(Object.assign({ nii: 500 }, afrm), 6141), 6415.2), 'credit code with net interest income stays a bank');
// בנק לפי קוד 6000 עד 6099: תמיד בנק, גם בלי תג
ok(!near(mg(afrm, 6021), 6415.2), 'bank code 6021 is always a bank');
// אנטרג׳י (יש תג חלק שוטף): החוב הקצר נשאר
ok(near(mg({ ltd: 30277.2, ltdNc: 27902, ltdCur: 2375.1, std: 657.8, intExp: 1336.7, assets: 71890.7, eq: 16923.1 }, 4911), 30935), 'Entergy keeps short-term debt');
console.log(`v0920 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
