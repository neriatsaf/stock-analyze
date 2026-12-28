// זמני: מספרי מניות ורווח למניה לפי סוג מניה, מהדוח האחרון
import fs from 'node:fs'; import { secGet } from './top-splits.mjs';
const get = secGet(process.env.SEC_UA), out = {};
for (const t of 'ARES BRK.B CNA COKE CQP ERIE FWONA HSY MSTR NUE ONC RKT RYAN SCCO SMMT STZ SUN TKO UHAL UI V WMG'.split(' ')) {
  const cik = Number(JSON.parse(fs.readFileSync(`data/edgar/${t}.json`)).cik), F = JSON.parse(await get(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`)).filings.recent; out[t] = [];
  for (const form of ['10-Q', '10-K']) { const i = F.form.indexOf(form); if (i < 0) { out[t].push([form, 'none']); continue; }
    const base = `https://www.sec.gov/Archives/edgar/data/${cik}/${F.accessionNumber[i].replace(/-/g, '')}/`, ix = JSON.parse(await get(base + 'index.json')), n = ix.directory.item.map(x => x.name).find(x => /_htm\.xml$/i.test(x)) || ix.directory.item.map(x => x.name).find(x => /\d{8}\.xml$/i.test(x)); if (!n) { out[t].push([form, F.filingDate[i], 'no instance']); continue; }
    const x = await get(base + n), C = {}; for (const m of x.matchAll(/<(?:xbrli:)?context[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?context>/g)) { const b = m[2]; C[m[1]] = { d: [...b.matchAll(/dimension="([^"]+)"[^>]*>\s*([^<\s]+)/g)].map(q => q[1].replace(/^.*:/, '') + '=' + q[2].replace(/^.*:/, '')), s: (b.match(/startDate>([^<]+)/) || [])[1], e: (b.match(/(?:endDate|instant)>([^<]+)/) || [])[1] }; }
    const f = []; for (const m of x.matchAll(/<(dei|us-gaap|[a-z0-9]+):(EntityCommonStockSharesOutstanding|EntityPublicFloat|TradingSymbol|Security12bTitle|EarningsPerShareBasic|EarningsPerShareDiluted|EarningsPerShareBasicAndDiluted|NetIncomeLossPerOutstandingLimitedPartnershipUnitBasicNetOfTax|NetIncomeLossPerOutstandingLimitedPartnershipUnitDiluted|WeightedAverageNumberOfSharesOutstandingBasic|WeightedAverageNumberOfDilutedSharesOutstanding|NetIncomeLoss|ProfitLoss|NetIncomeLossAvailableToCommonStockholdersBasic|EquivalentClassBNetEarningsPerShare|[A-Za-z]*PerShare[A-Za-z]*Basic[A-Za-z]*|CommonStockSharesOutstanding)\b[^>]*contextRef="([^"]+)"[^>]*>([^<]*)</g)) { const c = C[m[3]] || {}; if ((c.d || []).length > 1) continue; f.push([m[2], (c.d || []).join(), c.s || '', c.e, m[4]]); }
    out[t].push([form, F.filingDate[i], F.accessionNumber[i], f]); }
}
fs.writeFileSync('data/top/class-probe.json', JSON.stringify(out));
