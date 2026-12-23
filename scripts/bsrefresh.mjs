// בחירת חברות שצריך לקרוא את טבלת המאזן שלהן בעדכון היומי: אין עדיין קריאה של המאזן לתאריך של השנה האחרונה במאגר.
// מדפיס את הרשימה, עד MAX_BS חברות (ברירת מחדל 150, כ־5 בקשות לרשות לכל חברה, מתחת למגבלה של 10 בקשות בשנייה)
import fs from 'node:fs';
const MAX = Number(process.env.MAX_BS) || 150, near = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) <= 10 * 864e5;
const has = v => typeof v === 'number' && isFinite(v);
const pd = s => { const m = String(s).replace(/\./g, '').match(/[A-Za-z]{3,9} \d{1,2}, \d{4}/); const t = m ? Date.parse(m[0] + ' UTC') : NaN; return isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null; };
const out = [];
for (const f of fs.readdirSync('data/edgar').filter(f => /^[A-Z.]+\.json$/.test(f) && f !== 'index.json')) {
  const c = JSON.parse(fs.readFileSync(`data/edgar/${f}`, 'utf8')), L = (c.years || []).slice(-1)[0]; if (!L) continue;
  if (Date.now() - Date.parse(L.end) > 500 * 864e5) continue;
  const tag = has(L.ltd) || has(L.ltdNc) || has(L.std) || has(L.debtTot);
  const d = Math.max(has(L.debtTot) ? L.debtTot : 0, Math.max(has(L.ltd) ? L.ltd : 0, (L.ltdNc || 0) + (L.ltdCur || 0)) + (L.std || 0));
  const partial = tag && has(L.debtMat) && L.debtMat - d > 30 && d < 0.85 * L.debtMat;
  // מגרסה 0.9.18: כל חברה שהשנה החדשה שלה עוד לא נקראה מהמאזן, גם כשיש לה חוב מתויג, כי התגים לבד טועים לפעמים (וויליס טאוורס ווטסון).
  // קודם חברות בלי חוב מתויג או עם חוב מתויג חלקי, ואחריהן השאר
  const t = f.slice(0, -5), bp = `data/inspect/bs/${f}`;
  const B = fs.existsSync(bp) ? JSON.parse(fs.readFileSync(bp, 'utf8')) : null;
  const read = B && (B.filings || []).some(x => x.rows && (x.dates || []).some(s => { const q = pd(s); return q && near(q, L.end); }));
  if (!read) out.push({ t, first: !tag || partial });
}
out.sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0));
console.log(out.slice(0, MAX).map(x => x.t).join(' '));
