// מכניס לקובץ של חברה את מה שנקרא מטבלת המאזן שבדוח (data/edgar-bs.json): החוב, וההשקעות לטווח קצר. משמש את edgar.mjs ואת bsdebt.mjs.
const near10 = (o, end) => Object.keys(o || {}).find(e => Math.abs(Date.parse(e) - Date.parse(end)) <= 10 * 864e5), num = v => typeof v === 'number' && isFinite(v);
const F = { bsDebt: b => b.debt, bsOk: b => b.ok ? true : undefined, bsCur: b => b.cur ? true : undefined, bsLease: b => b.lease ? true : undefined, bsCurAmt: b => num(b.curAmt) ? b.curAmt : undefined };
export function applyDebt(c, bs) {
  let ch = false; const set = (y, k, v) => { if (v === undefined ? k in y : y[k] !== v) { ch = true; if (v === undefined) delete y[k]; else y[k] = v; } };
  for (const y of c.years || []) { const k = near10(bs, y.end), b = k && num(bs[k].debt) ? bs[k] : null; for (const [f, g] of Object.entries(F)) set(y, f, b ? g(b) : undefined); set(y, 'bsCurLtd', undefined); }
  return ch;
}
// השקעות לטווח קצר (sti) נספרות נוסף על המזומן רק כשהן לא כבר בתוכו. אצל חלק מהחברות הסעיף המתויג הוא פירוט של המזומן ושווי המזומן
// (AST ספייסמובייל, טארגט, ליונדלבזל). הראיות, מהרכוש השוטף במאזן: שורה של השקעות לטווח קצר, או שורה אחרת (״רכוש שוטף אחר״) שיכולה להכיל אותן.
// כשאין אף שורה כזאת, או כשהמזומן וההשקעות יחד גדולים מכל הרכוש השוטף, הן בתוך המזומן ולא נספרות שוב. ca: { תאריך: [שורת ההשקעות או null, השורה האחרת הגדולה] }
export function applySti(c, ca) {
  let ch = false, inCash = false;
  const fix = (y, v) => { const t = num(y.stiTag) ? y.stiTag : y.sti; if (!num(t)) return; if (v === t) { if ('stiTag' in y) { delete y.stiTag; ch = true; } if (y.sti !== t) { y.sti = t; ch = true; } return; } if (y.stiTag !== t || y.sti !== v) ch = true; y.stiTag = t; y.sti = v; };
  const over = y => { const t = num(y.stiTag) ? y.stiTag : y.sti, top = num(y.curA) ? y.curA : y.assets; return t > 0 && y.cash > 0 && top > 0 && y.cash + t > 1.005 * top; };
  for (const y of c.years || []) {
    const t = num(y.stiTag) ? y.stiTag : y.sti; if (!(t > 0) || !(y.cash > 0)) { inCash = false; continue; }
    const k = near10(ca, y.end), b = k && num(y.curA) ? ca[k] : null; let v = t;
    if (over(y) || (b && b[0] == null && !(b[1] >= 0.994 * t))) v = 0; else if (b && b[0] > t && y.cash + b[0] <= y.curA) v = b[0];
    inCash = v === 0; fix(y, v);
  }
  if (c.q && num(c.q.sti)) fix(c.q, inCash || over(c.q) ? 0 : num(c.q.stiTag) ? c.q.stiTag : c.q.sti);
  return ch;
}
