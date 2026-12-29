// אבחון: סעיפים חד־פעמיים בארבעת הרבעונים האחרונים מול השנה המלאה (מיליוני דולר)
const UA=process.env.SEC_UA, T=process.argv.slice(2), M=await (await fetch('https://www.sec.gov/files/company_tickers.json',{headers:{'User-Agent':UA}})).json();
const cik=Object.fromEntries(Object.values(M).map(x=>[x.ticker,String(x.cik_str).padStart(10,'0')]));
const RX=/Impairment|InProcess|AcquiredOtherThanThrough|GainLoss.*(Sale|Dispos|Divest|Business|Investment|Extinguish)|GainsLossesOnExtinguish|Restructuring|Litigation|LossContingencyLossInPeriod|DiscontinuedOperation|DeconsolidationGain|RemeasurementGain|ContingentConsideration.*(Change|Adjust)|IncomeTaxExpenseBenefit$|OtherNonoperatingIncomeExpense$|NonoperatingIncomeExpense$|EquitySecuritiesFvNiGainLoss$|UnrealizedGain|IncomeLossFromEquityMethodInvestments$|PensionAndOther.*(Settlement|Mark)|BusinessCombinationAcquisitionRelatedCosts$|ResearchAndDevelopmentExpense|^OperatingIncomeLoss$|^ProfitLoss$|^NetIncomeLoss$|DefinedBenefitPlan.*(Settlement|Curtail)/;
const D=864e5,len=x=>(Date.parse(x.end)-Date.parse(x.start))/D;
for(const t of T){try{const j=await (await fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik[t]}.json`,{headers:{'User-Agent':UA}})).json();const g=j.facts['us-gaap'],o=[];
 const ni=(g.NetIncomeLoss||g.ProfitLoss).units.USD.filter(x=>x.start),end=ni.map(x=>x.end).sort().pop();
 for(const [k,v] of Object.entries(g)){if(!RX.test(k)||!v.units.USD)continue;const u=v.units.USD.filter(x=>x.start);const L=(e,a,b)=>u.filter(x=>Math.abs(Date.parse(x.end)-Date.parse(e))<9*D&&len(x)>=a&&len(x)<=b).sort((a,b)=>a.filed<b.filed?1:-1)[0];
  const FYs=u.filter(x=>len(x)>345&&len(x)<380).sort((a,b)=>a.end<b.end?1:a.end>b.end?-1:a.filed<b.filed?1:-1),fy=FYs[0];
  const niF=ni.filter(x=>len(x)>345&&len(x)<380).map(x=>x.end).sort().pop();const f=fy&&Math.abs(Date.parse(fy.end)-Date.parse(niF))<9*D?fy.val:null;
  const m=Math.round((Date.parse(end)-Date.parse(niF))/D),y=L(end,m-12,m+12),p=y&&L(new Date(Date.parse(end)-365*D).toISOString().slice(0,10),m-12,m+12);
  if(f==null&&!y)continue;const ttm=y?(f||0)+y.val-(p?p.val:0):null;o.push([k,f,y&&y.val,p&&p.val,ttm]);}
 const n=o.find(x=>x[0]==='NetIncomeLoss')||o.find(x=>x[0]==='ProfitLoss');const big=Math.max(50e6,0.04*Math.abs(n?n[1]:0)),r=x=>x==null?'-':Math.round(x/1e6);
 console.log(`## ${t} ${end}`);for(const x of o.filter(x=>/^(NetIncomeLoss|OperatingIncomeLoss|IncomeTaxExpenseBenefit)$/.test(x[0])||Math.max(Math.abs(x[1]||0),Math.abs(x[4]||0),Math.abs(x[2]||0))>big).sort((a,b)=>Math.abs((b[4]??b[1]??0)-(b[1]||0))-Math.abs((a[4]??a[1]??0)-(a[1]||0))).slice(0,14))console.log(`  ${x[0].slice(0,95)} FY ${r(x[1])} | YTD ${r(x[2])} vs ${r(x[3])} | TTM ${r(x[4])}`);
}catch(e){console.log('##',t,'ERR',e.message)}await new Promise(r=>setTimeout(r,150))}
