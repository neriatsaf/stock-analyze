// גרסה 0.9.18: שנה חדשה שלא נקראה מהמאזן, חוב קצר ששווה לחוב לטווח ארוך, מאזן שגובר רק כשהוא מכסה את החלק השוטף, ושורת מקור אחת לתשואה על ההון
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const B = { form: '10-K', rev: 20000, ni: 1500, opInc: 2500, cash: 300, assets: 30000, eq: 12000 };
const mg = (ys, o = {}) => { w.mergeEdgar(o, { t: 'ZZ', years: ys.map((y, i) => Object.assign({ end: `${Y0 + i}-12-31`, filed: `${Y0 + 1 + i}-02-20` }, B, y)) }); return o; };
// השנים יחסית להיום: מ־0.9.21 דוח שנתי בן יותר מ־470 יום לא נותן חוב של היום
const Y0 = new Date().getFullYear() - 1;
const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 0.01 * b;
// 1. שנה חדשה עם חוב מתויג, בלי קריאת מאזן, אחרי שנה שנקראה: החוב לא ידוע עד הקריאה
let o = mg([{ ltd: 9685, ltdCur: 550, debtMat: 9685, bsDebt: 6306, bsOk: true, bsCur: true, bsCurAmt: 550 }, { ltd: 9685, ltdCur: 550, debtMat: 9685 }]);
ok(o.debt === undefined && (o._est || []).some(e => e[0] === 'debtUnk' && /עוד לא נקראה/.test(e[1])), 'unread new year is unknown with a note');
// 2. אותה שנה אחרי הקריאה: החוב מהמאזן
o = mg([{ ltd: 9685, ltdNc: 5756, ltdCur: 550, debtMat: 9685, bsDebt: 6306, bsOk: true, bsCur: true, bsCurAmt: 550 }, { ltd: 9685, ltdNc: 5950, ltdCur: 550, debtMat: 9685, bsDebt: 6500, bsOk: true, bsCur: true, bsCurAmt: 550 }]);
ok(near(o.debt, 6500), 'read new year uses the balance sheet: ' + o.debt);
// 3. חוב קצר ששווה לכל החוב לטווח ארוך: אותו סעיף
ok(near(mg([{ ltd: 253.6, ltdNc: 247, std: 253.6 }]).debt, 253.6), 'short-term debt equal to long-term debt counted once');
// 4. חוב קצר גבוה ב־2% מהחלק השוטף: בלי מקור אחר נחשב לאותו סעיף (קולגייט), ומאזן שמראה שני סעיפים מחזיר את שניהם (דומיניון)
{ const a4 = mg([{ ltd: 46332, ltdCur: 2409, std: 2457, assets: 100000, eq: 30000 }]).debt; const b4 = mg([{ ltd: 46332, ltdCur: 2409, std: 2457, assets: 100000, eq: 30000, bsDebt: 48941, bsOk: true, bsCur: true, bsCurAmt: 4866 }]).debt; ok(near(a4, 46332) && near(b4, 48941), 'short-term debt just above the current part: ' + a4 + ' / ' + b4); }
// 5. מאזן בלי שורת חלק שוטף, שהחלק השוטף בתגים חסר בו: התגים
ok(near(mg([{ ltd: 10443, ltdNc: 10443, ltdCur: 673, std: 0, bsDebt: 10443, bsOk: true, bsCur: true, bsCurAmt: 0 }]).debt, 11116), 'current part outside the balance sheet rows is kept');
// 6. מאזן שמכסה את החלק השוטף: המאזן גובר על התג ועל הטבלה
ok(near(mg([{ ltd: 134718, ltdCur: 9011, debtMat: 144664, bsDebt: 136100, bsOk: true, bsCur: true, bsCurAmt: 9011 }]).debt, 136100), 'balance sheet that covers the current part wins');
// 7. סך חוב מתויג ששווה לחלק שאינו שוטף ועוד החלק השוטף: החוב הקצר נשאר
ok(near(mg([{ ltdNc: 9205.7, ltdCur: 600, std: 757, debtTot: 9805.7 }]).debt, 10562.7), 'total tag equal to long-term debt keeps short-term debt');
// 8. שורת המקור של התשואה על ההון: הערה שמחליפה הערה של הספק מוחקת אותה
ok(/for \(const k of \['roic'\]\) if \(nw\.some/.test(html), 'one return-on-capital source line');
console.log(`v0918 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
