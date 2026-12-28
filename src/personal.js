/* מנתח המניות: שכבה אישית (רשימת מעקב, היסטוריה, השוואה לניתוח הקודם, קישור ישיר)
   גרסה 0.1.0. קובץ עצמאי. נטען אחרי הסקריפט הראשי ומחובר אליו בשלוש שורות (ראו README).
   כל ערך שמגיע מבחוץ עובר esc לפני שהוא נכנס ל־HTML. */
(function () {
  'use strict';
  const VERSION = '0.3.0';
  const KEY = 'sa4.personal';
  // המגבלות תלויות במקום: בדפדפן (האתר בגיטהאב) יש כ־5 מיליון תווים לכל האתר, ובדף בקלוד עד 100 מגה
  const LIM = { local: { hist: 20, full: 60, t: 150 }, memory: { hist: 20, full: 60, t: 150 }, claude: { hist: 100, full: 400, t: 1000 } };
  const lim = () => LIM[(S.store && S.store.kind) || 'local'] || LIM.local;
  const DEDUPE_MS = 15 * 60e3; // ניתוח של אותה מניה תוך רבע שעה מחליף את הקודם
  const BIG_CHANGE = 0.10;    // שינוי של 10% בשווי ההוגן מסומן
  const FKEY = 'sa4.full.';   // הפרטים המלאים של כל ניתוח: מפתח נפרד, כדי שמקום שנגמר לא יפגע ברשימה עצמה

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fin = v => typeof v === 'number' && isFinite(v);
  const n = v => fin(v) ? v : null;
  const ltr = s => `<bdi dir="ltr" class="num">${esc(s)}</bdi>`;
  const money = v => fin(v) ? ltr((v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : '—';
  const pctS = (v, d = 0) => fin(v) ? ltr((v * 100).toFixed(d) + '%') : '—';
  const dateS = iso => { const d = new Date(iso); return isNaN(d) ? '—' : ltr(d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' })); };
  const normT = t => String(t || '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '').slice(0, 12);
  const T_RE = /^[A-Z][A-Z0-9.\-]{0,11}$/;
  const $ = id => document.getElementById(id);

  /* ---------- אחסון ---------- */
  // מתאם: load() מחזיר { [ticker]: entry }, put(entry), del(ticker), clear()
  function localAdapter() {
    const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? (o.items || {}) : {}; } catch (e) { return {}; } };
    const write = items => { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, items })); return true; } catch (e) { return false; } };
    const mem = {};
    let ok = true; try { localStorage.setItem(KEY + '.t', '1'); localStorage.removeItem(KEY + '.t'); } catch (e) { ok = false; }
    return {
      kind: ok ? 'local' : 'memory',
      async load() { return read(); },
      async put(e) { const it = read(); it[e.t] = e; if (!write(it)) throw new Error('save'); },
      async del(t) { const it = read(); delete it[t]; write(it); },
      async clear() { write({}); for (const k of Object.keys(mem)) delete mem[k]; try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith(FKEY)) localStorage.removeItem(k); } } catch (e) {} },
      async putFull(id, o) { if (!ok) { mem[id] = o; return true; } try { localStorage.setItem(FKEY + id, JSON.stringify(o)); return true; } catch (e) { return false; } },
      async getFull(id) { if (!ok) return mem[id] || null; try { return JSON.parse(localStorage.getItem(FKEY + id) || 'null'); } catch (e) { return null; } },
      async delFull(id) { delete mem[id]; try { localStorage.removeItem(FKEY + id); } catch (e) {} }
    };
  }
  // לדף ב־Claude: מסמך פרטי לכל מניה תחת data/users/<id>. דורש הצהרה על db ו־user בדף.
  async function claudeDbAdapter() {
    if (!window.claude || typeof window.claude.use !== 'function') return null;
    const wait = (pr, ms) => Promise.race([pr, new Promise(r => setTimeout(() => r(null), ms))]);
    const [db, user] = await wait(Promise.all([window.claude.use('db'), window.claude.use('user')]), 8000).then(x => x || [null, null], () => [null, null]);
    if (!db || !user) return null;
    const id = await wait(Promise.resolve(user.id()), 8000).catch(() => null);
    if (!id) return null;
    const col = 'data/users/' + id, runs = col + '/lists/runs';
    return {
      kind: 'claude',
      async load() { const s = await db.collection(col).get(); const o = {}; for (const d of s.docs) { const v = d.data(); if (v && v.t) o[v.t] = JSON.parse(JSON.stringify(v)); } return o; },
      async put(e) { await db.doc(col + '/' + e.t).set(e); },
      async del(t) { await db.doc(col + '/' + t).delete(); },
      async clear() { const s = await db.collection(col).get(); for (const d of s.docs) await db.doc(col + '/' + d.id).delete(); const r = await db.collection(runs).get(); for (const d of r.docs) await db.doc(runs + '/' + d.id).delete(); },
      async putFull(id, o) { await db.doc(runs + '/' + id).set(o); return true; },
      async getFull(id) { const d = await db.doc(runs + '/' + id).get(); return d && d.exists ? JSON.parse(JSON.stringify(d.data())) : null; },
      async delFull(id) { await db.doc(runs + '/' + id).delete(); }
    };
  }

  /* ---------- מצב ---------- */
  const S = { items: {}, store: null, ready: false, ctx: null, last: null, clearArm: 0, open: null, opts: {}, panel: false, live: null, q: Promise.resolve() };

  // ניתוח מלפני 0.9.41, שבו חברה שנכשלה בבדיקה חיונית קיבלה את כל הציון (ועד 50 ב־0.9.40) ולא חצי ממנו. המספר השמור לא משתנה, ורק נכתב לידו למה
  const verN = v => String(v || '0').split('.').reduce((a, x) => a * 1000 + (parseInt(x, 10) || 0), 0), oldRule = r => !!r && r.verdict === 'לא עומדת בכללים' && verN(r.ver) < verN('0.9.41');
  const OLDN = 'הציון הזה לפי כלל קודם. היום חברה שנכשלה בבדיקה חיונית מקבלת חצי מהציון.';
  function recordOf(res, ctx) {
    const d = res.d || {}, v = res.val || {};
    return {
      at: new Date().toISOString(),
      price: n(d.price), fair: n(v.fair), target: n(v.target), tYear: fin(v.tYear) ? v.tYear : fin(v.yrs) && fin(ctx.Y) ? Math.round(ctx.Y + v.yrs) : null,
      annual: n(v.annual), h: n(v.h), mult: n(v.mult), score: n(res.score),
      verdict: res.verdict ? String(res.verdict.v || '') : '', vc: res.verdict ? String(res.verdict.c || '') : '',
      type: String(res.type || ''), risk: String(res.risk || ''),
      src: String(ctx.mode || ''), ver: String(ctx.ver || '')
    };
  }

  async function persist(e) {
    try { await S.store.put(e); } catch (err) { S.saveFailed = true; }
  }
  function trim() {
    const ks = Object.keys(S.items);
    const MAX_TICKERS = lim().t; if (ks.length <= MAX_TICKERS) return [];
    const drop = ks.filter(k => !S.items[k].watch).sort((a, b) => lastAt(S.items[a]) - lastAt(S.items[b])).slice(0, ks.length - MAX_TICKERS);
    drop.forEach(k => { dropFullOf(S.items[k].hist || []); delete S.items[k]; });
    return drop;
  }
  const lastAt = e => { const h = e.hist || []; return h.length ? Date.parse(h[h.length - 1].at) || 0 : 0; };
  const latest = e => (e && e.hist && e.hist.length) ? e.hist[e.hist.length - 1] : null;
  // הניתוח הקודם: האחרון שנשמר לפני יותר מרבע שעה
  function previous(e, now) {
    const h = (e && e.hist) || [];
    for (let i = h.length - 1; i >= 0; i--) if (now - (Date.parse(h[i].at) || 0) > DEDUPE_MS) return h[i];
    return null;
  }

  /* ---------- הפרטים המלאים של כל ניתוח ---------- */
  const runId = (t, at) => t + '_' + (Date.parse(at) || Date.now()).toString(36);
  // צילום של דף התוצאה כפי שהוצג, בלי כפתורים ובלי שורת המעקב. נשמר כמו שהוא, כדי שניתוח ישן יוצג עם המסקנה שלו גם אחרי שהכללים ישתנו
  function snapshot() {
    const rep = $('report'); if (!rep || !rep.querySelector('.hero')) return null;
    const c = rep.cloneNode(true);
    c.querySelectorAll('.deep').forEach(x => { if (x.querySelector('#deepStop')) x.remove(); });
    c.querySelectorAll('.sap-bar, button, script, style, .actions:empty').forEach(x => x.remove());
    c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
    const sl = $('srcList');
    const one = h => String(h || '').replace(/\s*\n\s*/g, ' ');
    const o = { v: 1, html: one(c.innerHTML), src: sl ? one(sl.innerHTML) : '', srcN: sl ? sl.children.length : 0 };
    // בדף בקלוד: גם התשובות הגולמיות של החיפוש, כדי שאפשר יהיה להריץ את הניתוח שוב בדיוק. רק כשהן לא גדולות מדי
    const raw = S.liveCtx && S.liveCtx.raw; if (raw) { try { const j = JSON.stringify(raw); if (j.length < 60000) o.raw = JSON.parse(j); } catch (e) {} }
    return o;
  }
  // מה שנשמר מוצג רק אחרי ניקוי: בלי סקריפטים, בלי טפסים ובלי קישורים שאינם https
  function clean(html) {
    // ניתוחים שנשמרו לפני תיקון הכיוון: תאריך שנחתך לשני קטעים מתאחד, ונקודה בסוף שם באנגלית יוצאת מהקטע
    const B0 = '<bdi dir="ltr" class="num">';
    html = String(html || '').split(B0).join('\u0001')
      .replace(/\u0001(\d{1,2}\.\d{1,2})<\/bdi>\.\u0001(\d{2,4})<\/bdi>/g, '\u0001$1.$2</bdi>')
      .replace(/\u0001([^<\u0001]*[A-Za-z][^<\u0001]*?)([.,;:!?]+)<\/bdi>/g, '\u0001$1</bdi>$2')
      .split('\u0001').join(B0);
    const t = document.createElement('template'); t.innerHTML = html;
    t.content.querySelectorAll('script,iframe,object,embed,form,input,textarea,select,button,link,meta,style,base').forEach(x => x.remove());
    for (const el of t.content.querySelectorAll('*')) for (const a of [...el.attributes]) {
      if (/^on/i.test(a.name) || (/^(href|src|xlink:href|action|formaction|srcset)$/i.test(a.name) && !/^(https:|#)/i.test(a.value.trim()))) el.removeAttribute(a.name);
    }
    return t.content;
  }
  const fullRuns = () => { const o = []; for (const e of Object.values(S.items)) for (const r of e.hist || []) if (r.full) o.push({ e, r }); return o.sort((a, b) => (Date.parse(a.r.at) || 0) - (Date.parse(b.r.at) || 0)); };
  // משאירים פרטים מלאים רק לניתוחים האחרונים. בישנים נמחקים הפרטים, והמספרים העיקריים נשארים
  async function pruneFull(keep) {
    const all = fullRuns(), drop = all.slice(0, Math.max(0, all.length - keep)), touched = new Set();
    for (const x of drop) { const id = x.r.full; x.r.full = ''; x.r.gone = 1; touched.add(x.e); try { await S.store.delFull(id); } catch (e) {} }
    return touched;
  }
  async function saveFull(rec, t, snap) {
    if (!snap) { rec.miss = 1; return new Set(); }
    const id = rec.full || runId(t, rec.at);
    snap.at = rec.at; snap.t = t;
    let ok = await S.store.putFull(id, snap).catch(() => false), touched = new Set();
    // אין מקום: מפנים את הפרטים של עשרת הניתוחים הישנים ביותר ומנסים שוב
    if (!ok) { touched = await pruneFull(Math.max(0, fullRuns().length - 10)); ok = await S.store.putFull(id, snap).catch(() => false); }
    rec.full = ok ? id : ''; delete rec.gone; if (ok) delete rec.miss; else rec.miss = 1;
    S.fullFailed = !ok;
    for (const e of await pruneFull(lim().full)) touched.add(e);
    return touched;
  }
  async function dropFullOf(recs) { for (const r of recs) if (r && r.full) { try { await S.store.delFull(r.full); } catch (e) {} } }
  const queue = fn => (S.q = S.q.then(fn, fn).catch(() => {}));

  /* ---------- ממשק ציבורי ---------- */
  // נקרא אחרי ניתוח חדש מנתונים שנאספו אוטומטית (לא אחרי כל שינוי ידני)
  async function saved(res, other, ctx) {
    if (!res || !res.type || !ctx || !ctx.auto) return;
    const t = normT(ctx.ticker || (res.d && res.d.ticker));
    if (!T_RE.test(t)) return;
    await whenReady();
    const rec = recordOf(res, ctx);
    const e = S.items[t] || { t, name: '', watch: false, hist: [] };
    e.name = String((res.d && res.d.name) || e.name || '').slice(0, 80);
    S.prevForReport = { t, rec: previous(e, Date.now()) };
    const last = latest(e);
    if (last && Date.now() - (Date.parse(last.at) || 0) < DEDUPE_MS) { rec.full = last.full || ''; e.hist[e.hist.length - 1] = rec; } else e.hist.push(rec);
    const H = lim().hist, old = e.hist.length > H ? e.hist.slice(0, e.hist.length - H) : [];
    // ניתוח שנמחק בגלל המגבלה נספר, כדי שחלון ההיסטוריה יגיד כמה נמחקו
    if (old.length) { e.hist = e.hist.slice(-H); e.dropped = (e.dropped || 0) + old.length; }
    S.items[t] = e;
    S.current = t; S.lastRes = res; S.live = t; S.liveAt = rec.at; S.liveCtx = ctx;
    const snap = snapshot();
    await queue(async () => {
      for (const k of trim()) { S.store.del(k).catch(() => {}); }
      await dropFullOf(old);
      const touched = await saveFull(rec, t, snap);
      await persist(e);
      for (const x of touched) if (x !== e) await persist(x);
    });
    decorate(); drawPanel(); drawQuick();
  }
  // נקרא כשהתוצאה של אותו ניתוח מתעדכנת בלי חיפוש חדש (התשובות של Claude הגיעו, או הניתוח הכתוב הסתיים)
  async function refresh(res, ctx) {
    if (!S.ready || !res || !res.type || !S.live) return;
    const t = S.live, e = S.items[t], last = latest(e);
    if (normT(res.d && res.d.ticker) !== t || !last || last.at !== S.liveAt) return;
    const rec = recordOf(res, Object.assign({}, S.liveCtx, ctx || {}));
    rec.at = last.at; rec.full = last.full || '';
    e.hist[e.hist.length - 1] = rec; S.lastRes = res;
    if (ctx && ctx.raw) S.liveCtx = Object.assign({}, S.liveCtx, { raw: ctx.raw });
    const snap = snapshot();
    await queue(async () => { const touched = await saveFull(rec, t, snap); await persist(e); for (const x of touched) if (x !== e) await persist(x); });
    drawMore(Object.values(S.items));
    document.dispatchEvent(new CustomEvent('sap:change'));
  }
  // נקרא בסוף כל run(): מוסיף לדוח את שורת המעקב ואת ההשוואה לניתוח הקודם
  function decorate(res) {
    const rep = $('report');
    if (!rep) return;
    const old = rep.querySelector('.sap-bar'); if (old) old.remove();
    if (res !== undefined) { S.lastRes = res; if (document.body.classList.contains('sap-viewing')) { S.before = null; document.body.classList.remove('sap-viewing'); } }
    const r = S.lastRes, t = S.current;
    if (!r || !r.type || !t || !S.ready) return;
    const rt = normT(r.d && r.d.ticker);
    // דוח בלי טיקר (הדגמה או נתונים ידניים) לא מקבל את הסרגל של המניה הקודמת
    if (rt !== t) return;
    const e = S.items[t];
    const box = document.createElement('div');
    box.className = 'sap-bar';
    let html = '';
    const p = S.prevForReport && S.prevForReport.t === t ? S.prevForReport.rec : null;
    if (p) html += `<p class="sap-diff">${diffLine(p, latest(e))}</p>`;
    html += `<div class="actions"><button type="button" class="sm" data-sap="watch" data-t="${esc(t)}" aria-pressed="${e && e.watch ? 'true' : 'false'}">${e && e.watch ? '★ במעקב' : '☆ הוספה למעקב'}</button>`;
    if (S.opts.links !== false && linkBase()) html += `<button type="button" class="sm" data-sap="link" data-t="${esc(t)}">העתקת קישור</button>`;
    html += `</div><div class="msg" data-sap-msg role="status"></div>`;
    if (S.saveFailed) html += `<p class="small">לא הצלחתי לשמור בדפדפן הזה, ולכן ההיסטוריה לא תישמר.</p>`;
    else if (S.store && S.store.kind === 'memory') html += `<p class="small">הדפדפן הזה לא מאפשר שמירה, ולכן ההיסטוריה תימחק כשתסגרו את הדף.</p>`;
    box.innerHTML = html;
    const disc = rep.querySelector('.disc');
    disc ? rep.insertBefore(box, disc) : rep.appendChild(box);
  }
  function diffLine(p, c) {
    if (!c) return '';
    const parts = [`בניתוח הקודם, ב־${dateS(p.at)}: ${esc(p.verdict || '—')}, שווי הוגן ${money(p.fair)}.`];
    const ch = [];
    if (p.verdict && c.verdict && p.verdict !== c.verdict) ch.push(`המסקנה השתנתה ל${esc(c.verdict)}`);
    if (fin(p.fair) && fin(c.fair) && p.fair > 0) {
      const r = c.fair / p.fair - 1;
      if (Math.abs(r) >= BIG_CHANGE) ch.push(`השווי ההוגן ${r > 0 ? 'עלה' : 'ירד'} ב־${pctS(Math.abs(r))}`);
    }
    if (fin(p.price) && fin(c.price) && p.price > 0) {
      const r = c.price / p.price - 1;
      if (Math.abs(r) >= BIG_CHANGE) ch.push(`המחיר ${r > 0 ? 'עלה' : 'ירד'} ב־${pctS(Math.abs(r))}`);
    }
    parts.push(ch.length ? `<b>${ch.join(', ')}.</b>` : 'אין שינוי גדול מאז.');
    return parts.join(' ');
  }

  /* ---------- שורה מהירה ליד החיפוש: רשימת המעקב והחיפושים האחרונים ---------- */
  function drawQuick() {
    const form = $('goForm'); if (!form) return;
    let q = $('sapQuick');
    if (!q) { q = document.createElement('div'); q.id = 'sapQuick'; q.className = 'sap-quick'; q.setAttribute('aria-label', 'רשימת המעקב והחיפושים האחרונים'); form.parentNode.insertBefore(q, form.nextSibling); }
    if (!S.ready) { q.innerHTML = ''; return; }
    const all = Object.values(S.items).filter(e => latest(e));
    // שורה אחת: קודם המניות במעקב, אחר כך החיפושים האחרונים, כל מניה פעם אחת. רק הטיקר, והשם בריחוף
    const w = all.filter(e => e.watch).sort((a, b) => a.t.localeCompare(b.t));
    const recent = all.filter(e => !e.watch).sort((a, b) => lastAt(b) - lastAt(a));
    const row = w.concat(recent).slice(0, 10);
    const chip = e => `<button type="button" class="sap-go${e.watch ? ' on' : ''}" data-sap="again" data-t="${esc(e.t)}" title="${esc(e.name || e.t)}" aria-label="${esc((e.name || e.t) + (e.watch ? ', במעקב' : ''))}">${e.watch ? '<span class="sap-dot" aria-hidden="true">★</span>' : ''}${ltr(e.t)}</button>`;
    let h = '';
    if (row.length) h += `<div class="sap-row">${row.map(chip).join('')}${w.length ? `<button type="button" class="sap-go sap-open" data-sap="panel" aria-expanded="${S.panel ? 'true' : 'false'}">${S.panel ? 'סגירת המעקב' : 'המעקב שלי'}</button>` : ''}</div>`;
    // בפעם הראשונה: כמה דוגמאות כדי להתחיל בלחיצה אחת
    else h += `<div class="sap-row">${[['AAPL', 'אפל'], ['MSFT', 'מיקרוסופט'], ['NVDA', 'אנבידיה'], ['KO', 'קוקה קולה']].map(([t, nm]) => `<button type="button" class="sap-go sap-try" data-sap="again" data-t="${t}" title="${t}">${esc(nm)}</button>`).join('')}</div>`;
    h += `<div class="msg" data-sap-msg role="status"></div>`;
    q.innerHTML = h;
    document.dispatchEvent(new CustomEvent('sap:change')); // האגף של המובילות מציג את התוצאה השמורה
  }

  /* ---------- לוח המעקב ---------- */
  function ensurePanel() {
    let p = $('sapPanel');
    if (p) return p;
    p = document.createElement('section');
    p.className = 'card'; p.id = 'sapPanel'; p.setAttribute('aria-label', 'המעקב שלי');
    const rep = $('report');
    if (rep && rep.parentNode) rep.parentNode.insertBefore(p, rep.nextSibling); else document.body.appendChild(p);
    p.addEventListener('click', onClick);
    return p;
  }
  function drawPanel() {
    const p = ensurePanel();
    const all = Object.values(S.items);
    const w = all.filter(e => e.watch).sort((a, b) => a.t.localeCompare(b.t));
    const recent = all.filter(e => latest(e)).sort((a, b) => lastAt(b) - lastAt(a)).slice(0, 10);
    let h = `<h2 class="sap-h">המעקב שלי</h2>`;
    if (!S.ready) { p.hidden = true; p.innerHTML = h; return; }
    p.hidden = !S.panel || !w.length;
    if (!w.length) { p.innerHTML = h; drawMore(all, recent); return; }
    if (w.length) {
      h += `<p class="small">המחירים הם מיום הניתוח.</p><div class="scroll"><table class="stack sap-t"><thead><tr><th>מניה</th><th>מסקנה</th><th>מחיר</th><th>שווי הוגן</th><th>מחיר מול שווי</th><th>תאריך</th><th></th></tr></thead><tbody>`;
      for (const e of w) {
        const r = latest(e) || {};
        const gap = fin(r.price) && fin(r.fair) && r.fair > 0 ? r.price / r.fair - 1 : null;
        h += `<tr><td data-l="מניה"><b>${ltr(e.t)}</b> <bdi class="small">${esc(e.name)}</bdi></td><td data-l="מסקנה"><span class="sap-rv ${vCls(r.verdict)}">${esc(r.verdict || '—')}</span></td><td data-l="מחיר">${money(r.price)}</td><td data-l="שווי הוגן">${money(r.fair)}</td><td data-l="מחיר מול שווי">${gap == null ? '—' : Math.abs(gap) < 0.005 ? 'שווה לשווי' : gap < 0 ? `נמוך ב־${pctS(-gap)}` : `גבוה ב־${pctS(gap)}`}</td><td data-l="תאריך">${r.at ? dateS(r.at) : '—'}</td><td class="sap-act"><button type="button" class="sm" data-sap="again" data-t="${esc(e.t)}">נתח שוב</button> <button type="button" class="sm" data-sap="hist" data-t="${esc(e.t)}" aria-expanded="${S.open === e.t}">היסטוריה</button> <button type="button" class="sm" data-sap="watch" data-t="${esc(e.t)}">הסרה</button></td></tr>`;
        if (S.open === e.t) h += `<tr class="sap-hrow"><td colspan="7">${histHTML(e)}</td></tr>`;
      }
      h += `</tbody></table></div>`;
    }
    p.innerHTML = h;
    drawMore(all, recent);
  }
  // ניתוחים אחרונים והורדה: בחלון המידע (בדף בלי חלון כזה, בתחתית לוח המעקב)
  function drawMore(all) {
    all = all || Object.values(S.items);
    const menu = $('menuMine'), host = menu || $('infoDlg') || $('sapPanel'); if (!host) return;
    let m = $('sapMore');
    if (!m) { m = document.createElement('div'); m.id = 'sapMore'; m.className = 'sap-more'; const ver = $('ver'); const at = !menu && ver && host.contains(ver) ? ver.closest('p') : null; at ? host.insertBefore(m, at) : host.appendChild(m); m.addEventListener('click', ev => { ev.stopPropagation(); onClick(ev); }); }
    let h = '';
    if (menu) menu.hidden = !all.length;
    if (all.length) {
      if (menu) h += '<h3>הניתוחים שלי</h3>';
      const nw = all.filter(e => e.watch).length;
      if (menu && nw) h += `<button type="button" class="sap-hbtn" data-sap="panel"><span>המעקב שלי</span><span class="small">${ltr(String(nw))}</span></button>`;
      h += `<button type="button" class="sap-hbtn" data-sap="history"><span>היסטוריה</span><span class="small">${ltr(String(Object.values(S.items).reduce((a, e) => a + (e.hist || []).length, 0)))}</span></button>`;
      // אחרי הלחיצה הראשונה על ״מחיקת הכול״ התפריט נשאר פתוח, כדי שאפשר יהיה לראות ״לחצו שוב״
      h += `<details class="more"${Date.now() < S.clearArm ? ' open' : ''}><summary>עוד</summary><div class="in"><div class="actions" style="margin-top:0"><button type="button" class="sm" data-sap="csv">הורדת ההיסטוריה כקובץ טבלה</button><button type="button" class="sm" data-sap="alerts">העתקת הרשימה להתראה</button><button type="button" class="sm" data-sap="clear">${Date.now() < S.clearArm ? 'לחצו שוב כדי למחוק הכול' : 'מחיקת הכול'}</button></div></div></details><div class="msg" data-sap-pmsg role="status"></div>`;
    }
    m.innerHTML = h;
  }
  /* ---------- היסטוריה: כל הניתוחים של כל המניות ---------- */
  function ensureHist() {
    let d = $('sapHist');
    if (d) return d;
    d = document.createElement('dialog'); d.id = 'sapHist'; d.setAttribute('aria-labelledby', 'sapHistT');
    d.innerHTML = '<div class="dlg-head"><h2 id="sapHistT">היסטוריה</h2><button type="button" class="ibtn" data-sap="histClose" aria-label="סגירה">✕</button></div><div id="sapHistIn"></div>';
    document.body.appendChild(d);
    d.addEventListener('click', ev => { if (ev.target === d) closeDlg(d); else onClick(ev); });
    return d;
  }
  const closeDlg = d => { if (!d) return; if (d.close && d.open) d.close(); else d.removeAttribute('open'); };
  const gapTxt = r => { const g = fin(r.price) && fin(r.fair) && r.fair > 0 ? r.price / r.fair - 1 : null; return g == null ? '' : Math.abs(g) < 0.005 ? 'שווה לשווי' : `${g > 0 ? 'גבוה' : 'נמוך'} ב־${pctS(Math.abs(g))} מהשווי`; };
  function drawHist() {
    const box = $('sapHistIn'); if (!box) return;
    const all = Object.values(S.items).filter(e => latest(e)).sort((a, b) => lastAt(b) - lastAt(a));
    if (!all.length) { box.innerHTML = '<p class="small">עוד אין ניתוחים שמורים.</p>'; return; }
    const L = lim(), gone = Object.values(S.items).reduce((a, e) => a + (e.hist || []).filter(r => r.gone).length, 0);
    box.innerHTML = `<p class="small">כל ניתוח נפתח כפי שהיה ביום שנעשה, בלי חיפוש חדש. נשמרים עד ${L.t} מניות (מניות במעקב לא נמחקות) ועד ${L.hist} ניתוחים לכל מניה, ו־${L.full} הניתוחים האחרונים נשמרים עם כל הפרטים. ניתוח ישן יותר נשאר עם המספרים העיקריים.${gone ? ` ב־${gone === 1 ? 'ניתוח אחד' : `${gone} ניתוחים`} נשארו רק המספרים העיקריים.` : ''}</p>` + all.map(e => `<section class="sap-hs"><h3>${ltr(e.t)} <bdi class="small">${esc(e.name)}</bdi>${e.watch ? ' <span class="small" aria-label="במעקב">★</span>' : ''}${e.dropped ? ` <span class="small">(${e.dropped === 1 ? 'ניתוח ישן אחד נמחק' : `${e.dropped} ניתוחים ישנים נמחקו`} בגלל המגבלה)</span>` : ''}</h3><ul class="sap-runs">${(e.hist || []).slice().reverse().map(r => `<li><button type="button" class="sap-run" data-sap="open" data-t="${esc(e.t)}" data-at="${esc(r.at)}"><span class="sap-rd">${dateS(r.at)}</span><span class="sap-rv ${vCls(r.verdict)}">${esc(r.verdict || '—')}</span><span class="small">${fin(r.score) ? `ציון ${ltr(String(Math.round(r.score)))}` : ''}${gapTxt(r) ? ` · ${gapTxt(r)}` : ''}${r.full ? '' : ' · בלי פרטים'}</span></button></li>`).join('')}</ul></section>`).join('');
  }
  function openHist() {
    closeDlg($('infoDlg'));
    const d = ensureHist(); drawHist();
    if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute('open', '');
  }
  // צבע המסקנה כמו בתוצאה עצמה
  const vCls = v => ({ 'עומדת בכללים': 'v-buy', 'לא עומדת בכללים': 'v-out', 'דורשת בדיקה': 'v-deep', 'גבולית': 'v-watch' })[v] || '';
  const timeS = iso => { const d = new Date(iso); return isNaN(d) ? '' : ltr(d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })); };
  // פותח ניתוח שמור במקום התוצאה, מהנתונים שנשמרו, בלי חיפוש ובלי מפתחות גישה
  async function showSaved(t, at) {
    const e = S.items[t], r = e && (e.hist || []).find(x => x.at === at); if (!r) return;
    closeDlg($('sapHist')); closeDlg($('infoDlg')); S.back = null;
    const rep = $('report'); if (!rep) return;
    const snap = r.full ? await S.store.getFull(r.full).catch(() => null) : null;
    const sl = $('srcList'), sd = $('srcDet'), sc = $('srcCount');
    if (!document.body.classList.contains('sap-viewing')) S.before = { html: rep.innerHTML, src: sl ? sl.innerHTML : '', srcHidden: sd ? sd.hidden : true, srcN: sc ? sc.textContent : '' };
    document.body.classList.add('sap-viewing');
    const head = `<div class="sap-saved" role="note"><p><b>ניתוח שמור</b> מ־${dateS(r.at)} ${timeS(r.at)}${r.ver ? `, גרסה ${ltr(r.ver)}` : ''}. המסקנה והמספרים הם כפי שהיו אז.${oldRule(r) ? ` ${OLDN}` : ''}</p><div class="actions"><button type="button" class="sm" data-sap="again" data-t="${esc(t)}">ניתוח מחדש</button><button type="button" class="sm" data-sap="closeSaved">חזרה</button></div></div>`;
    rep.innerHTML = head;
    if (snap && snap.html) {
      rep.appendChild(clean(snap.html));
      if (sl) { sl.textContent = ''; sl.appendChild(clean(snap.src)); }
      if (sd) sd.hidden = !snap.src;
      if (sc) sc.textContent = String(sl ? sl.children.length : '');
    } else {
      const why = r.miss ? 'לא היה מקום לשמור את כל הפרטים של הניתוח הזה, ולכן נשמרו רק המספרים העיקריים.' : !r.full && !r.gone ? 'בניתוח הזה נשמרו רק המספרים העיקריים, כי הוא נעשה לפני שהאתר שמר את כל הפרטים.' : r.gone ? 'הפרטים של הניתוח הזה נמחקו כדי לפנות מקום לניתוחים חדשים יותר. המספרים העיקריים נשארו.' : 'לא הצלחתי לקרוא את הפרטים השמורים של הניתוח הזה.';
      const row = (l, v) => v ? `<li><span>${l}</span><span class="val">${v}</span></li>` : '';
      rep.insertAdjacentHTML('beforeend', `<div class="hero"><div><h2><bdi>${esc(e.name || t)}</bdi></h2><div class="tick">${ltr(t)}</div></div>${r.verdict ? `<span class="verdict ${/^v-[a-z]+$/.test(r.vc) ? r.vc : ''}">${esc(r.verdict)}</span>` : ''}</div><p class="small">${why}</p><ul class="ckl sap-sum">${row('מחיר', money(r.price))}${row('שווי הוגן', money(r.fair))}${row('מחיר מול שווי', esc(gapTxt(r)))}${row('ציון', fin(r.score) ? ltr(String(Math.round(r.score))) : '')}${row('מחיר יעד', fin(r.target) ? money(r.target) + (r.tYear ? ` ל־${ltr(String(r.tYear))}` : '') : '')}</ul>`);
      if (sl) sl.textContent = ''; if (sd) sd.hidden = true;
    }
    if (rep.scrollIntoView) rep.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function closeSaved() {
    const rep = $('report'), b = S.before; S.before = null;
    document.body.classList.remove('sap-viewing');
    if (!rep) return;
    rep.innerHTML = b ? b.html : '';
    const sl = $('srcList'), sd = $('srcDet'), sc = $('srcCount');
    if (b && sl) sl.innerHTML = b.src; if (b && sd) sd.hidden = b.srcHidden; if (b && sc) sc.textContent = b.srcN;
    if (!b && sd) sd.hidden = true;
    const f = S.back; S.back = null; if (f) f();
  }
  function histHTML(e) {
    const rows = (e.hist || []).slice().reverse();
    return `<ul class="sap-rec">${rows.map((r, i) => { const prev = rows[i + 1]; const mark = prev && prev.verdict && r.verdict !== prev.verdict ? ' <b>(השתנה)</b>' : ''; return `<li>${dateS(r.at)}: ${esc(r.verdict || '—')}${mark}, מחיר ${money(r.price)}, שווי הוגן ${money(r.fair)}, תשואה צפויה ${pctS(r.annual, 1)} לשנה, ציון ${fin(r.score) ? ltr(String(r.score)) + (oldRule(r) ? ' (לפי כלל קודם)' : '') : '—'}${r.src === 'claude' ? ', נתונים מ־Claude' : ''}</li>`; }).join('')}</ul>`;
  }

  /* ---------- פעולות ---------- */
  async function onClick(ev) {
    const b = ev.target.closest('[data-sap]'); if (!b) return;
    const a = b.dataset.sap, t = normT(b.dataset.t);
    if (a === 'watch' && T_RE.test(t)) {
      const e = S.items[t]; if (!e) return;
      e.watch = !e.watch; await persist(e);
      // מציירים מחדש ואז כותבים את ההודעה בסרגל החדש, כי הכפתור הישן כבר לא בדף
      const where = b.closest('#sapPanel') ? '#sapPanel' : b.closest('#sapQuick') ? '#sapQuick' : '.sap-bar';
      decorate(); drawPanel(); drawQuick();
      const nb = document.querySelector(`${where} [data-sap="watch"][data-t="${t}"]`) || document.querySelector(`${where} [data-sap]`);
      if (nb) msg(nb, e.watch ? 'נוספה לרשימת המעקב.' : 'הוסרה מרשימת המעקב.', true);
    } else if (a === 'again' && T_RE.test(t)) analyzeTicker(t);
    else if (a === 'panel' && b.closest('#infoDlg')) { closeDlg($('infoDlg')); S.panel = true; drawPanel(); drawQuick(); const p = $('sapPanel'); if (p && p.scrollIntoView) p.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (a === 'panel') { S.panel = !S.panel; drawPanel(); drawQuick(); const p = $('sapPanel'); if (S.panel && p && p.scrollIntoView) p.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (a === 'hist') { S.open = S.open === t ? null : t; drawPanel(); }
    else if (a === 'history') openHist();
    else if (a === 'histClose') closeDlg($('sapHist'));
    else if (a === 'open' && T_RE.test(t)) showSaved(t, b.dataset.at);
    else if (a === 'closeSaved') closeSaved();
    else if (a === 'link' && T_RE.test(t)) copy(linkBase() + '?t=' + encodeURIComponent(t), b);
    else if (a === 'csv') exportCSV(b);
    else if (a === 'alerts') copy(alertText(), b, 'הועתק. אפשר להדביק את זה בצ׳אט ולבקש התראה.');
    else if (a === 'clear') {
      if (Date.now() < S.clearArm) { S.clearArm = 0; S.items = {}; S.current = null; S.prevForReport = null; try { await S.store.clear(); } catch (e) {} decorate(); drawPanel(); drawQuick(); drawHist(); }
      else { S.clearArm = Date.now() + 5000; drawPanel(); setTimeout(() => { if (S.clearArm && Date.now() >= S.clearArm) { S.clearArm = 0; drawPanel(); } }, 5100); }
    }
  }
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('#report [data-sap], #sapQuick [data-sap]'); if (b) onClick(ev); });
  function msg(b, text, ok) {
    const box = b.closest('.sap-bar, #sapPanel, #sapQuick, #sapMore');
    const el = box && box.querySelector('[data-sap-msg], [data-sap-pmsg]');
    if (el) { el.className = 'msg ' + (ok ? 'ok' : 'bad'); el.textContent = text; }
  }
  async function copy(text, b, okText) {
    try { await navigator.clipboard.writeText(text); msg(b, okText || 'הועתק.', true); }
    catch (e) { msg(b, 'הדפדפן חסם את ההעתקה.', false); }
  }
  function analyzeTicker(t) {
    if (document.body.classList.contains('sap-viewing')) { closeDlg($('sapHist')); S.before = null; document.body.classList.remove('sap-viewing'); }
    const q = $('q'), f = $('goForm');
    if (!q || !f) return;
    q.value = t;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    f.requestSubmit ? f.requestSubmit() : $('goBtn') && $('goBtn').click();
  }
  function linkBase() {
    if (typeof S.opts.links === 'string') return S.opts.links;
    const l = window.location;
    return l && l.protocol === 'https:' ? l.origin + l.pathname : '';
  }
  function alertText() {
    const w = Object.values(S.items).filter(e => e.watch && latest(e) && fin(latest(e).fair));
    if (!w.length) return 'אין מניות ברשימת המעקב עם שווי הוגן.';
    return ['רשימת מעקב להתראה: להודיע לי כשהמחיר יורד מתחת לשווי ההוגן', ...w.map(e => { const r = latest(e); return `${e.t} | שווי הוגן ${r.fair.toFixed(2)} | מחיר ביום הניתוח ${fin(r.price) ? r.price.toFixed(2) : '—'} | נכון ל־${r.at.slice(0, 10)}`; })].join('\n');
  }
  async function exportCSV(b) {
    const cell = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : s; };
    const head = ['ticker', 'name', 'watch', 'date', 'verdict', 'price', 'fair', 'target', 'target_year', 'annual_return', 'hurdle', 'multiple', 'score', 'type', 'risk', 'source', 'version'];
    const lines = [head.join(',')];
    for (const e of Object.values(S.items)) for (const r of e.hist || []) lines.push([e.t, e.name, e.watch ? 1 : 0, r.at, r.verdict, r.price, r.fair, r.target, r.tYear, r.annual, r.h, r.mult, r.score, r.type, r.risk, r.src, r.ver].map(cell).join(','));
    const text = '\ufeff' + lines.join('\n'), fname = `stock-history-${new Date().toISOString().slice(0, 10)}.csv`;
    // בדף ב־Claude קובץ יורד רק דרך יכולת ההורדות של הדף
    if (window.claude) {
      let dl = null; try { dl = await window.claude.use('downloads'); } catch (e) { dl = null; }
      if (dl) { try { await dl.save({ filename: fname, data: text }); msg(b, 'הקובץ ירד.', true); } catch (e) { copy(text, b, 'ההורדה לא אושרה, אז העתקתי את הטבלה כטקסט.'); } }
      else copy(text, b, 'בדף הזה אי אפשר להוריד קובץ, אז העתקתי את הטבלה כטקסט.');
      return;
    }
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = fname;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
      msg(b, 'הקובץ ירד.', true);
    } catch (e) { copy(text, b, 'ההורדה נחסמה, אז העתקתי את הטבלה כטקסט.'); }
  }

  /* ---------- קישור ישיר: ?t=AAPL ---------- */
  function deepLink() {
    let t = '';
    try { const raw = String(new URLSearchParams(window.location.search).get('t') || '').trim(); if (/^[A-Za-z][A-Za-z0-9.\-]{0,11}$/.test(raw)) t = raw.toUpperCase(); } catch (e) {}
    if (!T_RE.test(t)) return;
    const q = $('q'); if (q && !q.value) q.value = t;
    let tries = 0;
    const tick = () => { const b = $('goBtn'); if (b && !b.disabled && !b.hidden) return analyzeTicker(t); if (++tries < 60) setTimeout(tick, 500); };
    setTimeout(tick, 300);
  }

  /* ---------- סגנון ---------- */
  function style() {
    if ($('sapStyle')) return;
    const st = document.createElement('style'); st.id = 'sapStyle';
    st.textContent = '.sap-bar{border-top:1px solid var(--line);margin-top:16px;padding-top:4px}.sap-diff{margin:12px 0 0}.sap-h{font-size:20px;margin:0 0 8px}.sap-t td{vertical-align:middle}.sap-act{white-space:nowrap}.sap-act .sm{margin-block:2px}.sap-rec{margin:6px 0;padding-inline-start:20px}.sap-rec li{margin:6px 0}.sap-hrow td{background:var(--card2)}#sapPanel{margin-top:16px}@media (max-width:600px){.sap-act{white-space:normal}}.sap-quick{margin-top:12px}.sap-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px}.sap-lbl{font-size:13px;color:var(--muted,#666);margin-inline-end:4px}.sap-chip{display:inline-flex;align-items:stretch;border:1px solid var(--line);border-radius:999px;overflow:hidden;background:var(--card,#fff)}.sap-chip.on{border-color:#d4a017}.sap-chip button{border:0;background:transparent;padding:4px 10px;font:inherit;font-size:14px;cursor:pointer;color:inherit;min-height:44px}.sap-chip .sap-star{padding:4px 8px;border-inline-start:1px solid var(--line);color:#b8860b;font-size:16px}.sap-nm{font-size:12px;color:var(--muted,#666)}.sap-tip{margin-top:6px}.sap-hbtn{display:flex;justify-content:space-between;align-items:center;width:100%;background:none;border-top:1px solid var(--line);border-radius:0;padding:12px 2px;color:var(--ink);font-weight:600}.sap-hbtn:hover{background:none}#sapHist{max-width:min(560px,calc(100vw - 24px))}#sapHistIn{max-height:70vh;overflow:auto;margin-top:6px}#sapHistIn>p.small{margin:0 0 12px}.sap-hs{border-top:1px solid var(--line);padding:10px 0}.sap-hs h3{font-size:16px;margin:0 0 4px}.sap-runs{list-style:none;margin:0;padding:0}.sap-run{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline;width:100%;text-align:start;background:none;border-radius:10px;padding:9px 6px;min-height:44px;color:var(--ink);font-weight:400}.sap-run:hover{background:var(--card2)}.sap-rd{color:var(--mute);min-width:64px}.sap-rv{font-weight:600}.sap-rv[class*=" v-"]{padding:1px 10px;border-radius:999px;font-size:14px}.sap-saved{background:var(--card2);border-radius:14px;padding:10px 14px;margin:0 0 16px}.sap-saved p{margin:0}.sap-saved .actions{margin-top:8px}body.sap-viewing #editDet,body.sap-viewing #goMsg{display:none}';
    document.head.appendChild(st);
  }

  /* ---------- אתחול ---------- */
  let readyP = null;
  const whenReady = () => readyP || init();
  function init(opts) {
    if (readyP) return readyP;
    S.opts = opts || {};
    style(); ensurePanel(); drawPanel();
    readyP = (async () => {
      let st = null;
      if (S.opts.storage === 'claude' || (S.opts.storage == null && window.claude)) st = await claudeDbAdapter().catch(() => null);
      S.store = st || localAdapter();
      try { S.items = (await S.store.load()) || {}; } catch (e) { S.items = {}; }
      for (const k of Object.keys(S.items)) { const e = S.items[k]; if (!e || !T_RE.test(e.t || '') || !Array.isArray(e.hist)) delete S.items[k]; }
      S.ready = true; drawPanel(); decorate(); drawQuick();
    })();
    if (S.opts.deepLink !== false) deepLink();
    return readyP;
  }

  // הניתוח האחרון ששמור למניה, אם יש: מוצג מיד, בלי חיפוש. מחזיר false כשאין, ואז מי שקרא מריץ ניתוח חדש
  // קריאת הניתוחים השמורים יכולה עוד לא להסתיים כשלוחצים מיד אחרי פתיחת הדף, ולכן מחכים לה עד ארבע שניות. back: לאן חוזרים בלחיצה על ״חזרה״
  const find = t => [t, t.replace(/\./g, '-'), t.replace(/-/g, '.')].map(k => S.items[k]).find(e => latest(e)) || null;
  async function openLast(t, back) {
    if (!S.ready) await Promise.race([whenReady(), new Promise(r => setTimeout(r, 4000))]);
    const e = S.ready && find(normT(t)); if (!e) return false;
    await showSaved(e.t, latest(e).at); S.back = back || null;
    return true;
  }
  window.SAP = Object.freeze({ version: VERSION, init, saved, refresh, decorate, openLast, oldRule, last: t => S.ready ? latest(find(normT(t))) : null, _state: S });
  // מציגים את רשימת המעקב והחיפושים האחרונים כבר בפתיחת הדף, לא רק אחרי הניתוח הראשון
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => whenReady()); else setTimeout(() => whenReady(), 0);
})();
