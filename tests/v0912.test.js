// גרסה 0.9.12: ממצאים מהסריקה של כל החברות. חוב לא גדול מכל ההתחייבויות, והכנסות שלא יכולות להיות נכונות לא נכנסות
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const md = last => { const o = {}; w.mergeEdgar(o, { years: [{ end: '2024-12-31', rev: last.rev, ni: 100, eq: 1000 }, { end: '2025-12-31', ni: 100, ...last }] }); return o; };
// 1. חוב קצר שמופיע גם כחלק השוטף (כמו LITE): לא נספר פעמיים, כי זה יותר מכל ההתחייבויות
let o = md({ ltd: 1637.4, ltdNc: 40.5, ltdCur: 1596.9, std: 1596.9, eq: 4643.9, assets: 7307.5, intExp: 21.8, rev: 1500 });
ok(o.debt === 1637.4, 'short-term counted once: ' + o.debt);
// 2. פירעונות של השנה הבאה שכבר בתוך סך החוב (כמו CPT)
o = md({ ltd: 3900.8, ltdNc: 3900.8, ltdCur: 1155.5, eq: 4362.5, assets: 9043, intExp: 138.2, rev: 1500 });
ok(o.debt === 3900.8, 'next-year maturities not added: ' + o.debt);
// 3. חוב רגיל שקטן מההתחייבויות לא משתנה
o = md({ ltdNc: 800, ltdCur: 100, std: 50, eq: 2000, assets: 5000, intExp: 40, rev: 3000 });
ok(o.debt === 950, 'normal debt unchanged: ' + o.debt);
// 4. רווח גדול פי 3 מההכנסות בכמה שנים (מושג הכנסות חלקי, כמו CPT): ההכנסות לא נכנסות להיסטוריית השוליים
o = {}; w.mergeEdgar(o, { years: [2021, 2022, 2023, 2024, 2025].map(y => ({ end: `${y}-12-31`, rev: 10, ni: 300, eq: 4000 })) });
ok(!(o._mH && o._mH.length), 'impossible revenue dropped: ' + JSON.stringify(o._mH));
// 5. שנה אחת עם הכנסות שקופצות פי 30 מול שתי השכנות (כמו IONQ 2022) יוצאת, והשאר נשארות
o = {}; w.mergeEdgar(o, { years: [[2021, 2.1], [2022, 1235], [2023, 22], [2024, 43.1], [2025, 130]].map(([y, r]) => ({ end: `${y}-12-31`, rev: r, ni: -50, eq: 500 })) });
ok(o._mH && o._mH.length === 4 && !o._mH.some(m => m[1] === 1235), 'isolated revenue spike dropped: ' + JSON.stringify(o._mH));
// 6. הכנסות רגילות נשארות כולן
o = {}; w.mergeEdgar(o, { years: [2021, 2022, 2023, 2024, 2025].map((y, i) => ({ end: `${y}-12-31`, rev: 1000 + i * 100, ni: 100, eq: 800 })) });
ok(o._mH && o._mH.length === 5, 'normal revenue kept');
console.log(`v0912 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
