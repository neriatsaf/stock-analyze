// גרסה 0.9.27: מינוס של מספר שלילי אחרי אות יחס נשאר צמוד למספר, ומשפטים עם ערך שלילי כתובים במילים או עטופים.
// בסוגריים המרובעים: מה שבתוך קטע משמאל לימין
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
const parts = s => w.B(s).replace(/<bdi dir="ltr" class="num">([^<]*)<\/bdi>/g, '[$1]').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const cases = [
 ['ההכנסות השתנו ב־-12%', 'ההכנסות השתנו ב־[-12%]'], ['ההכנסות השתנו ב-−12%', 'ההכנסות השתנו ב־[−12%]'], ['ל--5%', 'ל־[-5%]'], ['ל־(-5%)', 'ל־([-5%])'], ['מ־-5% ל־3%', 'מ־[-5%] ל־[3%]'],
 ['הפסד ב־-$3.6B', 'הפסד ב־[-$3.6B]'], ['שנה/-3%', 'שנה/[-3%]'], ['תשואה:-5%', 'תשואה:[-5%]'], ['תשואה: -5% לשנה', 'תשואה: [-5%] לשנה'], ['פי -13.1', 'פי [-13.1]'],
 ['(-153.1%), ולכן', '([-153.1%]), ולכן'], ['ב־0%', 'ב־[0%]'], ['ב־-0.4', 'ב־[-0.4]'], ['12-חודשי', '[12]-חודשי'], ['שנה/10%', 'שנה/[10%]'], ['10:1', '[10:1]'], ['5-7%', '[5-7%]']];
for (const [s, want] of cases) ok(parts(s) === want, `${s} -> ${parts(s)} (want ${want})`);

if (typeof w.BH !== 'function' || typeof w.BT !== 'function') ok(false, 'BH and BT are missing');
else {
  const bh = w.BH('תשואה: <b>-50.2%</b> לשנה, <bdi dir="ltr" class="num">-3</bdi> ו־-4%');
  ok(/<b><bdi dir="ltr" class="num">-50\.2%<\/bdi><\/b>/.test(bh) && /ו־<bdi dir="ltr" class="num">-4%<\/bdi>/.test(bh) && !/<bdi[^>]*><bdi/.test(bh), 'BH wraps numbers outside tags and leaves existing chunks alone: ' + bh);
  ok(w.BH('&#39;5&quot;') === '&#39;<bdi dir="ltr" class="num">5</bdi>&quot;', 'BH leaves HTML entities alone');
  const bt = w.BT('ההכנסות השתנו ב־-12% מול 3%');
  ok(bt === 'ההכנסות השתנו ב־\u2066-12%\u2069 מול \u20663%\u2069', 'BT isolates each number in plain text: ' + JSON.stringify(bt));
  const src = require('fs').readFileSync(process.env.SA_HTML, 'utf8');
  ok(/יתכווץ ב־/.test(src) && /ירידה של כ־/.test(src) && /ירדו ב־\$\{pc\(-g1\)\}/.test(src) && !/ההכנסות השתנו ב־\$\{pc\(g1\)\}/.test(src), 'negative growth and revenue pace are written in words');
}
console.log(`v0927 tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
