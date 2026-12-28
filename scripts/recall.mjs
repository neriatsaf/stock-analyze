// זמני: האם ההודעות לבדן מזהות נכון את כל הקפיצות שמספר המניות כבר הכריע
process.env.TOP_NO_RUN = '1'; import fs from 'node:fs'; const T = await import('./top-daily.mjs'), X = await import('./top-splits.mjs');
const J = f => JSON.parse(fs.readFileSync(f)), S = J('data/top/px.json'), SH = J('data/top/shares.json'), cik = {}; for (const f of fs.readdirSync('data/edgar')) if (/^[A-Z.]+\.json$/.test(f)) { const c = J('data/edgar/' + f); if (c.cik) cik[c.t] = c.cik; }
const need = [], truth = {}; for (const t in S.jumps) for (const j of S.jumps[t]) { const k = T.jumpKind(j, (SH[t] || {}).e, S.cus[t]); if (k && cik[t] && (j[1] < 0.72 || k.k !== 1)) { need.push([t, cik[t], j[0], j[1]]); truth[t + j[0]] = k.k; } }
const DB = {}, open = {}; await X.evidence(need, X.secGet(process.env.SEC_UA), DB, open); let ok = 0; for (const [t, , d] of need) { const e = DB[t] && DB[t][d]; if (e && Math.abs(Math.log(e.k / truth[t + d])) < 0.02) ok++; else console.log('RECALL diff', t, d, 'truth', truth[t + d], 'notices', JSON.stringify(e || open[t + ' ' + d])); }
console.log('RECALL', ok, 'of', need.length, 'splits', Object.values(truth).filter(x => x !== 1).length);
