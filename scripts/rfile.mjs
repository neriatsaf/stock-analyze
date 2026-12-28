// קריאה של טבלה אחת מתוך דוח (הקבצים R*.htm של הרשות): כותרת, תאריכים ושורות, במיליונים
export const txt = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#8212;|&mdash;|&#8211;|&ndash;/g, '—').replace(/&#8217;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim();
export const num = s => { const t = txt(s).replace(/[$,\s]/g, ''); if (!t || t === '—' || t === '-' || t === '–') return t ? 0 : null; const neg = /^\(.*\)$/.test(t); const v = parseFloat(t.replace(/[()]/g, '')); return isFinite(v) ? (neg ? -v : v) : null; };
export function parseR(html) {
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
