// בדיקה זמנית: שורות ההשקעה בדוח תזרים המזומנים של הדוח השנתי האחרון
import fs from 'node:fs';
const src = fs.readFileSync('scripts/balance.mjs', 'utf8'), cut = src.slice(src.indexOf('const txt ='), src.indexOf('const map ='));
const { parseR, txt } = new Function(cut + ';return { parseR, txt }')();
const UA = process.env.SEC_UA; const get = async u => { for (let i = 0; i < 3; i++) { await new Promise(r => setTimeout(r, 180)); const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.ok) return r.text(); if (r.status === 404) return null; } return null; };
for (const t of process.argv.slice(2)) {
  const c = JSON.parse(fs.readFileSync(`data/edgar/${t}.json`)), cik = String(Number(c.cik)); const sub = JSON.parse(await get(`https://data.sec.gov/submissions/CIK${cik.padStart(10, '0')}.json`)), r = sub.filings.recent, i = r.form.findIndex(f => /^(10-K|20-F|40-F|10-KT)$/.test(f)); if (i < 0) { console.log('##', t, 'no annual'); continue; }
  const dir = `https://www.sec.gov/Archives/edgar/data/${cik}/${r.accessionNumber[i].replace(/-/g, '')}`, fsx = await get(dir + '/FilingSummary.xml'); if (!fsx) { console.log('##', t, 'no summary'); continue; }
  const reps = [...fsx.matchAll(/<Report[^>]*>([\s\S]*?)<\/Report>/gi)].map(m => ({ short: txt((m[1].match(/<ShortName>([\s\S]*?)<\/ShortName>/i) || [])[1]), file: txt((m[1].match(/<HtmlFileName>([\s\S]*?)<\/HtmlFileName>/i) || [])[1]) }));
  const cf = reps.filter(x => /cash flow/i.test(x.short) && !/parenthetical|detail|polic|table/i.test(x.short)).slice(0, 2); const x = cf[0]; if (!x) { console.log('##', t, 'no cf', reps.slice(0, 9).map(z => z.short).join(' / ')); continue; }
  const p = parseR(await get(dir + '/' + x.file)); console.log('##', t, r.form[i], r.reportDate[i], x.short, p.dates.join(' | '));
  let on = false; for (const q of p.rows) { const inv = /invest/i.test(q.sec) ; if (inv || /capital expend|property|equipment|accrued/i.test(q.label)) console.log(`   ${inv ? 'I' : '-'} ${q.label.slice(0, 90)} :: ${q.vals.slice(0, 3).join(' ; ')}`); }
}
