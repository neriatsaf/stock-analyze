// מדידות מהדוחות השנתיים (10-K) ומהדיווחים המיידיים (8-K) של כל חברה, כפי שהוגשו בכל שנה.
// שומר רק מספרים לכל שנה, בלי טקסט מהדוחות. רץ ב־GitHub Actions עם איש הקשר מהסוד SEC_UA.
import fs from 'node:fs';
import path from 'node:path';

const UA = process.env.SEC_UA;
if (!UA) { console.log('SEC_UA secret is missing.'); process.exit(1); }
const OUT = 'data/filings';
const LIST = process.env.FL_LIST || '.cache/prices/_list.json';
const FROM = 2013, TO = new Date().getUTCFullYear();
const STALE = 30 * 864e5; // מודדים מחדש חברה שהמדידה שלה בת יותר מחודש
const BUDGET = Number(process.env.FL_MINUTES || 330) * 60000, start = Date.now();
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function get(url, json) {
  for (let a = 0; a < 3; a++) {
    const w = last + 160 - Date.now(); if (w > 0) await sleep(w); last = Date.now(); // כ־6 בקשות בשנייה, מתחת ל־10
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip, deflate' } });
      if (r.status === 404) return null;
      if (r.status === 429 || r.status === 403) { console.log('sec status', r.status, url); await sleep(10000); continue; }
      if (!r.ok) { await sleep(1000); continue; }
      return json ? await r.json() : await r.text();
    } catch (e) { await sleep(2000); }
  }
  return null;
}
// טקסט נקי מתוך HTML
const strip = h => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').replace(/&amp;/gi, '&').replace(/&#8217;|&rsquo;/gi, "'").replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ');
// סעיף גורמי הסיכון: הקטע הארוך ביותר בין "Item 1A" ל־"Item 1B" או "Item 2" (מדלג על תוכן העניינים)
function riskSection(t) {
  const re = /item\s*1a\.?\s*[-–—:]?\s*risk\s*factors/gi; let m, best = '';
  while ((m = re.exec(t))) {
    const rest = t.slice(m.index + m[0].length, m.index + 600000);
    const e = rest.search(/item\s*1b\.?\s*[-–—:]?\s*unresolved|item\s*2\.?\s*[-–—:]?\s*properties/i);
    const seg = e > 0 ? rest.slice(0, e) : '';
    if (seg.length > best.length) best = seg;
  }
  return best;
}
const words = t => { const m = new Map(); for (const w of t.toLowerCase().match(/[a-z]{3,}/g) || []) m.set(w, (m.get(w) || 0) + 1); return m; };
const cosine = (a, b) => { let d = 0, na = 0, nb = 0; for (const [, v] of a) na += v * v; for (const [, v] of b) nb += v * v; for (const [k, v] of a) { const u = b.get(k); if (u) d += v * u; } return na && nb ? d / Math.sqrt(na * nb) : null; };

function measure(text) {
  const t = text;
  const cust = (t.match(/(accounted|represented|comprised)\s+for\s+(approximately\s+)?\d{2}(\.\d+)?\s*%\s+of\s+(our\s+|the\s+company's\s+|total\s+|net\s+|consolidated\s+){0,3}(revenue|revenues|net\s+sales|sales)/gi) || []).length
    + (t.match(/\d{2}(\.\d+)?\s*%\s+of\s+(our\s+|total\s+|net\s+|consolidated\s+){0,3}(revenue|revenues|net\s+sales|sales)\s+(was|were)\s+(derived\s+)?from\s+(one|two|three|a\s+single|our\s+largest)/gi) || []).length;
  // רק כשההנהלה קובעת שהבקרה לא הייתה אפקטיבית, ולא ניסוח של "אם נמצא חולשה"
  const weak = /internal\s+control\s+over\s+financial\s+reporting\s+(was|were)\s+not\s+effective|disclosure\s+controls\s+and\s+procedures\s+(were|was)\s+not\s+effective/i.test(t) ? 1 : 0;
  // רק קביעה שיש ספק ממשי, ולא "עלול לעורר ספק"
  const gc = /(there\s+is|there\s+exists|these\s+(conditions|factors|matters)(\s+\w+){0,3}\s+raise)\s+substantial\s+doubt\s+(about|regarding|as\s+to)\s+(our|the\s+company's|its)\s+ability\s+to\s+continue\s+as\s+a\s+going\s+concern/i.test(t) ? 1 : 0;
  return { cust, weak, gc };
}

async function filingsOf(cik) {
  const c10 = String(cik).padStart(10, '0');
  const sub = await get(`https://data.sec.gov/submissions/CIK${c10}.json`, true);
  if (!sub) return null;
  const all = [];
  const add = f => { for (let i = 0; i < f.form.length; i++) all.push({ form: f.form[i], date: f.filingDate[i], acc: f.accessionNumber[i], doc: f.primaryDocument[i], items: f.items ? f.items[i] : '' }); };
  add(sub.filings.recent);
  for (const x of sub.filings.files || []) { if (x.filingTo < `${FROM}-01-01`) continue; const f = await get(`https://data.sec.gov/submissions/${x.name}`, true); if (f) add(f); }
  return all;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  // רשימת החברות: מקובץ הרשימה אם יש, ואחרת כל החברות שיש להן דוחות במאגר
  const tickers = (fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : JSON.parse(fs.readFileSync('data/edgar/index.json', 'utf8')).tickers).filter(t => t !== 'SPY');
  let done = 0, skipped = 0;
  for (const t of tickers) {
    if (Date.now() - start > BUDGET) break;
    const of = path.join(OUT, t + '.json');
    if (fs.existsSync(of)) { const old = JSON.parse(fs.readFileSync(of, 'utf8')); if (old.v >= 4 && Date.now() - Date.parse(old.upd || 0) < STALE) { skipped++; continue; } }
    const ef = path.join('data/edgar', t + '.json'); if (!fs.existsSync(ef)) continue;
    const cik = JSON.parse(fs.readFileSync(ef, 'utf8')).cik;
    const fl = await filingsOf(cik);
    if (!fl) { console.log('no submissions', t); continue; }
    const years = {};
    // דיווחים מיידיים על עזיבה או מינוי של מנהלים בכירים (סעיף 5.02), לפי שנת ההגשה
    // רק הדיווח המקורי, בלי תיקונים (8-K/A), כדי שאותו אירוע לא ייספר פעמיים
    for (const f of fl) if (f.form === '8-K' && /5\.02/.test(f.items || '')) { const y = Number(f.date.slice(0, 4)); if (y >= FROM && y <= TO) (years[y] ||= {}).exec = ((years[y] || {}).exec || 0) + 1; }
    // הדוחות השנתיים, מהישן לחדש
    const tenK = fl.filter(f => f.form === '10-K' && f.date >= `${FROM}-01-01` && f.date <= `${TO}-12-31`).sort((a, b) => a.date < b.date ? -1 : 1);
    let prev = null;
    for (const f of tenK) {
      const h = await get(`https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${f.acc.replace(/-/g, '')}/${f.doc}`);
      // דוח שלא נקרא: השנה הבאה לא תושווה לדוח ישן יותר
      if (!h) { prev = null; continue; }
      const text = strip(h), rs = riskSection(text), wv = rs.length > 2000 ? words(rs) : null;
      const m = measure(text);
      const y = Number(f.date.slice(0, 4));
      const row = (years[y] ||= {});
      Object.assign(row, { filed: f.date, cust: m.cust, weak: m.weak, gc: m.gc, riskLen: rs.length, riskSim: wv && prev ? Math.round(cosine(wv, prev) * 1e6) / 1e6 : null });
      // פרק שלא חולץ: גם כן לא משווים את השנה הבאה לדוח ישן יותר
      prev = wv;
    }
    fs.writeFileSync(of, JSON.stringify({ v: 4, upd: new Date().toISOString().slice(0, 10), t, cik, years }));
    done++;
    if (done % 25 === 0) console.log(`done ${done}, ${Math.round((Date.now() - start) / 60000)} min`);
  }
  const fresh = t => { const f = path.join(OUT, t + '.json'); if (!fs.existsSync(f)) return false; const o = JSON.parse(fs.readFileSync(f, 'utf8')); return o.v >= 4 && Date.now() - Date.parse(o.upd || 0) < STALE; };
  const left = tickers.filter(t => fs.existsSync(path.join('data/edgar', t + '.json')) && !fresh(t)).length;
  console.log(`done ${done}, had ${skipped}, left ${left}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `done=${left === 0}\n`);
}
main().catch(e => { console.error(e); process.exit(1); });
