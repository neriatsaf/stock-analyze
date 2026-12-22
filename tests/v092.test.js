// בדיקות לגרסה 0.9.2: שאלות שלא נענו לא נספרות בציון, ושאלות בלי נתונים לא חוסמות את המסקנה
// הרצה: SA_HTML=path/to/stock-analyzer-vX.html node v092.test.js   (צריך jsdom)
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8').replace('<script>{\n', '<script>\n').replace('\n}</script>', '\n</script>');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ''); } };
const errs = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
  w.addEventListener('error', e => errs.push(e.message)); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
  w.fetch = async () => ({ ok: true, status: 200, json: async () => [] });
} });
const w = dom.window, E = s => w.eval(s);
setTimeout(() => {
  ok(!errs.length, 'page loads without errors', errs);
  // ציון: שאלה שלא נענתה לא מוסיפה ולא מורידה. אותה מניה עם כל השאלות פתוחות, ועם השאלות הפתוחות מסומנות כקלות, מקבלת אותו ציון
  const sc = E(`(() => { const k = Object.keys(DEMOS)[0], D = DEMOS[k];
    const base = analyze(D.d, {}, { typeSel: 'auto', ignoreUnk: true, light: [], low: [], qwhy: {} });
    const lightAll = analyze(D.d, {}, { typeSel: 'auto', ignoreUnk: true, light: CONFIG.questions.map(q => q.id), low: [], qwhy: {} });
    const answered = analyze(D.d, D.q || {}, { typeSel: 'auto', ignoreUnk: true, light: [], low: [], qwhy: {} });
    const rowsOnly = (() => { const r = base.rows.filter(r => !(r.info || r.warn || r.ctx || r.s === 'na' || r.s === 'skip')); let g = 0, m = 0; for (const x of r) { const wt = x.must ? CONFIG.weights.must : x.heavy ? CONFIG.weights.heavy : x.bonus ? CONFIG.weights.bonus : CONFIG.weights.normal; m += wt; g += wt * (x.s === 'pass' ? 1 : x.s === 'border' ? 0.5 : 0); } return m ? Math.round(g / m * 100) : null; })();
    return [base.score, lightAll.score, rowsOnly, answered.score, base.qrows.filter(r => r.s === 'na').length]; })()`);
  ok(sc[0] === sc[1], 'light or not, unanswered questions give the same score', sc);
  ok(sc[0] === sc[2], 'with every question unanswered, the score is the checks alone', sc);
  ok(sc[4] > 0, 'the demo really has unanswered questions', sc);
  // מסקנה: שאלה קלה פתוחה לא חוסמת ״עומדת בכללים״, ושאלה חשובה פתוחה עם נתונים כן
  const vd = E(`(() => { const out = {}; for (const k of Object.keys(DEMOS)) { const D = DEMOS[k];
    const q = {}; for (const qq of CONFIG.questions) q[qq.id] = 'yes';
    const a = analyze(D.d, q, { typeSel: 'auto', ignoreUnk: true, light: [], low: [], qwhy: {} });
    if (a.verdict && a.verdict.c === 'v-buy') { const q2 = { ...q }; delete q2.noDivTrap;
      out.k = k; out.heavy = analyze(D.d, q2, { typeSel: 'auto', ignoreUnk: true, light: [], low: [], qwhy: {} }).verdict.c;
      out.light = analyze(D.d, q2, { typeSel: 'auto', ignoreUnk: true, light: ['noDivTrap'], low: [], qwhy: {} }).verdict.c; break; } } return out; })()`);
  ok(!!vd.k && (vd.light === 'v-buy' && vd.heavy !== 'v-buy'), 'an open question without data does not block the verdict', vd);
  ok(E(`DATA_GAP_Q.join()`) === 'noJump,momentum,noDivTrap', 'questions the data may not answer are listed');
  // מוניטין: בלי נתוני מוניטין אין תשובה (קודם נענה ״כן״ כאילו המוניטין לא גדל)
  const gw = E(`(() => [autoAnswers({ assets: 1000, gwY: 2023, gw0: null, gw2: null, niA: 10, opInc: 12 }, { shares: 10 }, 'technology').noJump || null,
    (autoAnswers({ assets: 1000, gwY: 2023, gw0: 500, gw2: 100, niA: 10, opInc: 12 }, { shares: 10 }, 'technology').noJump || {}).a])()`);
  ok(gw[0] === null && gw[1] === 'no', 'goodwill question answered only with goodwill figures', gw);
  // דיבידנד של מניה זרה: נשמר כשהתשואה סבירה, ונמחק כשהוא כנראה במטבע מקומי
  const dv = E(`(() => { const mk = div => ({ name: 'SAPX', _cur: 'EUR', price: 230, marketCap: 230000, _ordSh: 1000, revTTM: 30000, niTTM: 6000, ni1: 6500, ni2: 7000, _facts: { divPS: div, niA: 6000, opInc: 8000, revs: [30000], nis: [6000] } });
    const a = mk(2.5), b = mk(80), c = mk(0); toUsd(a, { rate: 1.07, date: '2026-12-22', src: 'test' }, 'SAPX', 1); toUsd(b, { rate: 1.07, date: '2026-12-22', src: 'test' }, 'SAPX', 1); toUsd(c, { rate: 1.07, date: '2026-12-22', src: 'test' }, 'SAPX', 1);
    return [a._facts.divPS, b._facts.divPS, c._facts.divPS]; })()`);
  ok(dv[0] === 2.5 && dv[1] === null && dv[2] === 0, 'a foreign dividend is kept when its yield is sane', dv);
  // מזומן עד הרווח: חברה רווחית בלי הפסדים צפויים עוברת גם כשנתון המזומן חסר
  const rw = E(`(() => { const k = CHECKS.find(c => c.id === 'runway'); return [k.run({ d: {}, x: { need: 0, needKnown: true } }).s, k.run({ d: {}, x: { need: 500, needKnown: true } }).s]; })()`);
  ok(rw[0] === 'pass' && rw[1] === 'na', 'a profitable company passes the cash runway check without a cash figure', rw);
  // צמיחה שהמחיר מניח: אדום רק כשכמעט אף חברה דומה לא הגיעה לזה
  const ic = E(`[implCls({ c5: 0.21, br: { med: 0.06, p: 14 } }), implCls({ c5: 0.4, br: { med: 0.06, p: 2 } }), implCls({ c5: 0.05, br: { med: 0.06, p: 60 } })]`);
  ok(ic[0] === 's-border' && ic[1] === 's-fail' && ic[2] === 's-pass', 'implied growth colors', ic);
  const txt = fs.readFileSync(process.env.SA_HTML, 'utf8');
  ok(!txt.includes('כתשובה באמצע') && !txt.includes('משפיעות על הציון רק מעט'), 'site text no longer says unanswered questions count');
  console.log(`v092 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}, 400);
