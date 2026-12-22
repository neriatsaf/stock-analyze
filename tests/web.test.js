// בדיקות לגרסת האתר שאפשר להתקין: קובץ האפליקציה, הסמלים, שכבת השמירה וכפתור ההתקנה.
// הרצה: SA_HTML=path/to/index.html node web.test.js   (הקבצים manifest.webmanifest, sw.js ו־icons ליד הדף)
const fs = require('fs'), path = require('path'), vm = require('vm');
const { JSDOM } = require('jsdom');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ''); } };
const dir = path.dirname(process.env.SA_HTML), html = fs.readFileSync(process.env.SA_HTML, 'utf8');
// קובץ האפליקציה
const man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.webmanifest'), 'utf8'));
ok(man.name === 'מנתח מניות' && man.lang === 'he' && man.dir === 'rtl', 'Hebrew name, right to left', man);
ok(man.display === 'standalone' && man.start_url === './' && man.scope === './', 'opens as an app, at the site folder', man);
ok(/^#[0-9a-f]{6}$/i.test(man.theme_color) && /^#[0-9a-f]{6}$/i.test(man.background_color), 'colors set');
const png = f => { const b = fs.readFileSync(path.join(dir, f)); return b.slice(1, 4).toString() === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; };
for (const ic of man.icons) { const s = png(ic.src); ok(s && `${s[0]}x${s[1]}` === ic.sizes, 'icon size matches ' + ic.src, s); }
ok(man.icons.some(i => i.sizes === '192x192' && i.purpose === 'any') && man.icons.some(i => i.sizes === '512x512' && i.purpose === 'any') && man.icons.some(i => i.purpose === 'maskable'), 'icons Android and Chrome need');
ok(String(png('icons/apple-touch-icon.png')) === '180,180', 'iPhone icon 180');
// הדף
ok(html.includes('<link rel="manifest" href="manifest.webmanifest">') && html.includes('rel="apple-touch-icon"') && html.includes('apple-mobile-web-app-capable'), 'page links the app file and iPhone tags');
ok(!/href="\//.test(html.match(/<head>[\s\S]*<\/head>/)[0]), 'relative paths, so the site works in its sub-folder');
// שכבת השמירה
const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
ok(!sw.includes('__VERSION__'), 'worker has the version');
const L = {}, calls = [];
const self = { location: { origin: 'https://neriatsaf.github.io' }, registration: { scope: 'https://neriatsaf.github.io/stock-analyze/' }, addEventListener: (t, f) => { L[t] = f; }, skipWaiting() {}, clients: { claim() {} } };
vm.runInNewContext(sw, { self, caches: { match: () => Promise.resolve(null), open: () => Promise.resolve({ put() {}, addAll: () => Promise.resolve() }), keys: () => Promise.resolve([]) }, fetch: () => Promise.resolve({ ok: true, clone() { return this; } }), URL, Promise, console });
const ev = (url, mode = 'no-cors', method = 'GET') => { let used = false; L.fetch({ request: { url, mode, method }, respondWith() { used = true; } }); return used; };
ok(ev('https://neriatsaf.github.io/stock-analyze/', 'navigate'), 'the page itself is served offline');
ok(ev('https://neriatsaf.github.io/stock-analyze/icons/icon-192.png'), 'icons served from the saved copy');
ok(!ev('https://financialmodelingprep.com/api/v3/profile/AAPL?apikey=SECRET'), 'data provider calls with the key are never handled');
ok(!ev('https://www.alphavantage.co/query?function=OVERVIEW&symbol=AAPL&apikey=SECRET'), 'second provider calls are never handled');
ok(!ev('https://neriatsaf.github.io/stock-analyze/data/edgar/AAPL.json'), 'data files in the site always come from the network');
ok(!ev('https://neriatsaf.github.io/stock-analyze/?x=1'), 'addresses with a query are not handled');
ok(!ev('https://neriatsaf.github.io/other/'), 'pages outside the site folder are not handled');
ok(!ev('https://neriatsaf.github.io/stock-analyze/', 'navigate', 'POST'), 'only reads');
// כפתור ההתקנה
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://neriatsaf.github.io/stock-analyze/', beforeParse(w) {
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {}; w.fetch = async () => ({ ok: true, status: 200, json: async () => [] });
} });
setTimeout(async () => {
  const w = dom.window, b = w.document.getElementById('installBtn');
  ok(b && b.hidden, 'install button hidden until the browser offers it');
  let shown = 0; const e = new w.Event('beforeinstallprompt'); e.prompt = () => { shown++; }; e.userChoice = Promise.resolve({ outcome: 'accepted' });
  w.dispatchEvent(e);
  ok(!b.hidden, 'install button shows when the browser offers it');
  b.click(); await new Promise(r => setTimeout(r, 20));
  ok(shown === 1 && b.hidden, 'pressing it opens the install prompt', shown);
  console.log(`web tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}, 400);
