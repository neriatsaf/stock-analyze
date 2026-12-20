// מושך מחירי סוף חודש (מותאמים לפיצולים ולדיבידנדים) מ־Tiingo אל מטמון פרטי של GitHub Actions.
// המחירים לא נשמרים במאגר ולא מתפרסמים באתר, לפי תנאי השימוש האישי של Tiingo. נשמרים באתר רק סיכומי הבדיקה לאחור.
import fs from 'node:fs';
import path from 'node:path';

const KEY = process.env.TIINGO_KEY;
if (!KEY) { console.log('TIINGO_KEY secret is missing. Add it in Settings > Secrets and variables > Actions.'); process.exit(1); }
const DIR = process.env.BT_PRICES || '.cache/prices';
const N = Math.min(499, Number(process.env.BT_MAX || 499)); // עד 500 סמלים בחודש בחינם, כולל SPY
const BUDGET = Number(process.env.PX_MINUTES || 330) * 60000;
const GAP = 76000; // 47 בקשות לשעה, מתחת למגבלה של 50
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(DIR, { recursive: true });

// רשימה קבועה: SPY ועוד 499 החברות הגדולות לפי השווי הציבורי האחרון בדוחות
const LIST = path.join(DIR, '_list.json');
let list;
if (fs.existsSync(LIST)) list = JSON.parse(fs.readFileSync(LIST, 'utf8'));
else {
  const cos = fs.readdirSync('data/edgar').filter(f => /^[A-Z.]+\.json$/.test(f) && f !== 'index.json').map(f => {
    const c = JSON.parse(fs.readFileSync(path.join('data/edgar', f), 'utf8'));
    const fl = (c.float || []).slice(-1)[0];
    return { t: c.t, v: fl ? fl.v : 0 };
  }).sort((a, b) => b.v - a.v);
  list = ['SPY', ...cos.slice(0, N).map(c => c.t)];
  fs.writeFileSync(LIST, JSON.stringify(list));
}
const file = t => path.join(DIR, t.replace(/[^A-Z0-9.]/g, '') + '.json');
const todo = list.filter(t => !fs.existsSync(file(t)));
console.log(`list ${list.length}, have ${list.length - todo.length}, todo ${todo.length}`);

const start = Date.now(); let last = 0, got = 0, stop = false;
for (const t of todo) {
  if (Date.now() - start + GAP > BUDGET) break;
  const w = last + GAP - Date.now(); if (w > 0) await sleep(w); last = Date.now();
  const sym = t.replace(/\./g, '-').toLowerCase();
  try {
    const r = await fetch(`https://api.tiingo.com/tiingo/daily/${encodeURIComponent(sym)}/prices?startDate=2014-01-01&resampleFreq=monthly&format=json`, { headers: { Authorization: `Token ${KEY}`, 'Content-Type': 'application/json' } });
    if (r.status === 404) { fs.writeFileSync(file(t), '{}'); continue; }
    if (r.status === 429 || r.status === 401 || r.status === 403) { console.log('tiingo status', r.status, (await r.text()).slice(0, 200)); stop = true; break; }
    if (!r.ok) { console.log('tiingo status', r.status, 'for', t); continue; }
    const a = await r.json(), m = {};
    for (const x of Array.isArray(a) ? a : []) if (x.date && x.adjClose > 0) m[x.date.slice(0, 7)] = x.adjClose;
    fs.writeFileSync(file(t), JSON.stringify(m)); got++;
  } catch (e) { console.log('tiingo error', t, e && e.message); }
}
const left = list.filter(t => !fs.existsSync(file(t))).length;
console.log(`fetched ${got}, left ${left}${stop ? ', stopped by Tiingo' : ''}`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `done=${left === 0}\nstopped=${stop}\n`);
