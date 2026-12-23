// קריאה של המאזן עצמו מתוך שלושת הדוחות השנתיים (10-K) האחרונים: כל השורות בצד ההתחייבויות, עם הערכים.
// מיועד לבדוק חוב אצל חברות שאין להן סעיף חוב מתויג במושגים הסטנדרטיים. לבדיקה בלבד, לא לאתר.
// שימוש: TICKERS="ARES GRMN" SEC_UA=... node scripts/balance.mjs   כותב ל־data/inspect/bs/<T>.json
import fs from 'node:fs';
const UA = process.env.SEC_UA || '';
const want = String(process.env.TICKERS || '').split(/[\s,]+/).map(s => s.trim().toUpperCase()).filter(s => /^[A-Z.]{1,6}$/.test(s));
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, kind = 'json') {
  for (let i = 0; i < 3; i++) {
    await sleep(180);
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.ok) return kind === 'json' ? r.json() : r.text();
    if (r.status === 404) return null;
    await sleep(1500 * (i + 1));
  }
  return null;
}
const txt = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#8212;|&mdash;|&#8211;|&ndash;/g, '—').replace(/&#8217;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim();
const num = s => { const t = txt(s).replace(/[$,\s]/g, ''); if (!t || t === '—' || t === '-' || t === '–') return t ? 0 : null; const neg = /^\(.*\)$/.test(t); const v = parseFloat(t.replace(/[()]/g, '')); return isFinite(v) ? (neg ? -v : v) : null; };
function parseR(html) {
  const head = (html.match(/<th[^>]*class="tl"[^>]*>([\s\S]*?)<\/th>/i) || [])[1] || '';
  const h = txt(head);
  // היחידה של הסכומים: ״$ in Millions״ גובר על יחידה של מספר המניות (״shares in Thousands״). יש דוחות שבהם היחידה כתובה רק בכותרות העמודות
  const ths = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map(m => txt(m[1])).join(' ');
  const u$ = (h.match(/\$\s*in\s*(billions?|millions?|thousands?)/i) || ths.match(/\$\s*in\s*(billions?|millions?|thousands?)/i) || [])[1];
  const scale = u$ ? (/billion/i.test(u$) ? 1000 : /thousand/i.test(u$) ? 0.001 : 1) : /billion/i.test(h) ? 1000 : /thousand/i.test(h) && !/shares in thousands/i.test(h) ? 0.001 : /million/i.test(h) ? 1 : 1e-6;
  const dates = [...html.matchAll(/<th[^>]*class="th"[^>]*>([\s\S]*?)<\/th>/gi)].map(m => txt(m[1])).filter(s => /\d{4}/.test(s));
  const rows = []; let sec = '';
  for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr[1].matchAll(/<td[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/td>/gi)];
    if (!cells.length) continue;
    const lab = cells.find(c => /\bpl\b/.test(c[1])); if (!lab) continue;
    const label = txt(lab[2]);
    // כל תא אחרי שם השורה נשמר במקומו, גם ריק (null), כדי שערך לא יזוז לשנה אחרת
    const vals = cells.filter(c => c !== lab && /\b(num|nump|text)\b/.test(c[1])).map(c => { if (!/num/.test(c[1])) return null; const v = num(c[2]); return v == null ? null : Math.round(v * scale * 10) / 10; });
    if (!vals.some(v => v != null)) { sec = label; continue; }
    rows.push({ label, sec, vals });
  }
  return { title: h.slice(0, 160), dates, rows };
}
const map = await get('https://www.sec.gov/files/company_tickers.json');
const cikOf = {}; for (const v of Object.values(map || {})) cikOf[String(v.ticker).toUpperCase().replace('-', '.')] = String(v.cik_str);
// חברת אחזקות חדשה בלי דוח שנתי: המאזן מהדוחות של החברה הקודמת (data/edgar-cik-prev.json), כמו בנתוני הדוחות
const PREVC = fs.existsSync('data/edgar-cik-prev.json') ? JSON.parse(fs.readFileSync('data/edgar-cik-prev.json', 'utf8')) : {};
for (const [t, v] of Object.entries(PREVC)) if (v && v.cik && fs.existsSync(`data/edgar/${t}.json`) && JSON.parse(fs.readFileSync(`data/edgar/${t}.json`, 'utf8')).prevCik) cikOf[t] = String(Number(v.cik));
fs.mkdirSync('data/inspect/bs', { recursive: true });
for (const t of want) {
  const cik = cikOf[t]; if (!cik) { console.log('no cik', t); continue; }
  const sub = await get(`https://data.sec.gov/submissions/CIK${cik.padStart(10, '0')}.json`); if (!sub) { console.log('no submissions', t); continue; }
  const r = sub.filings && sub.filings.recent || {}; const out = [];
  for (let i = 0; i < (r.form || []).length && out.length < (Number(process.env.BS_FILINGS) || 3); i++) {
    if (r.form[i] !== '10-K' && r.form[i] !== '20-F' && r.form[i] !== '40-F') continue;
    const acc = r.accessionNumber[i], dir = `https://www.sec.gov/Archives/edgar/data/${cik}/${acc.replace(/-/g, '')}`;
    const fsx = await get(`${dir}/FilingSummary.xml`, 'text'); if (!fsx) { out.push({ acc, form: r.form[i], report: r.reportDate[i], err: 'no summary' }); continue; }
    const reps = [...fsx.matchAll(/<Report[^>]*>([\s\S]*?)<\/Report>/gi)].map(m => ({ short: txt((m[1].match(/<ShortName>([\s\S]*?)<\/ShortName>/i) || [])[1]), file: txt((m[1].match(/<HtmlFileName>([\s\S]*?)<\/HtmlFileName>/i) || [])[1]), cat: txt((m[1].match(/<MenuCategory>([\s\S]*?)<\/MenuCategory>/i) || [])[1]) }));
    const bs = reps.find(x => /statement/i.test(x.cat) && /balance sheet|financial condition|financial position|statements? of condition/i.test(x.short) && !/parenthetical/i.test(x.short));
    if (!bs || !bs.file) { out.push({ acc, form: r.form[i], report: r.reportDate[i], err: 'no balance sheet', reports: reps.filter(x => /statement/i.test(x.cat)).map(x => x.short).slice(0, 8) }); continue; }
    const html = await get(`${dir}/${bs.file}`, 'text'); if (!html) { out.push({ acc, form: r.form[i], report: r.reportDate[i], err: 'no report file' }); continue; }
    out.push({ acc, form: r.form[i], report: r.reportDate[i], name: bs.short, ...parseR(html) });
  }
  // קריאה שנכשלה לא מוחקת קריאה טובה מהעבר: דוח שלא נקרא הפעם נשאר כפי שנקרא קודם
  const fp = `data/inspect/bs/${t}.json`, old = fs.existsSync(fp) ? (JSON.parse(fs.readFileSync(fp, 'utf8')).filings || []) : [];
  for (let k = 0; k < out.length; k++) if (out[k].err) { const o = old.find(x => x.acc === out[k].acc && x.rows); if (o) out[k] = o; }
  for (const o of old) if (o.rows && !out.some(x => x.acc === o.acc) && out.length < 3 && !out.some(x => x.report === o.report)) out.push(o);
  if (!out.some(x => x.rows) && old.some(x => x.rows)) { console.log(t, 'read failed, old data kept'); continue; }
  fs.writeFileSync(`data/inspect/bs/${t}.json`, JSON.stringify({ t, cik, name: sub.name, upd: new Date().toISOString().slice(0, 10), unit: 'USD millions', filings: out }, null, 0));
  console.log(t, out.map(o => o.err || o.rows.length).join(' '));
}
