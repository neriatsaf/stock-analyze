const {JSDOM}=require('jsdom');const fs=require('fs');
const html=fs.readFileSync(process.env.SA_HTML,'utf8');const errs=[],urls=[];
const mode=process.argv[2];
const Y=new Date().getFullYear();
const fmp={'search-symbol':[],'search-name':[{symbol:'AAPL',name:'Apple Inc.',exchange:'NASDAQ',currency:'USD'},{symbol:'APC.DE',name:'Apple Inc.',exchange:'XETRA',currency:'EUR'}],
 profile:[{companyName:'Apple Inc.',price:230,marketCap:3.45e12,country:'US',sector:'Technology',industry:'Consumer Electronics'}],'shares-float':[{freeFloat:99.9,floatShares:1.48e10,outstandingShares:1.481e10}],
 'income-statement':[{fiscalYear:String(Y),revenue:4e11,netIncome:1e11,weightedAverageShsOutDil:1.49e10},{fiscalYear:String(Y-1),revenue:3.8e11,netIncome:9.5e10},{fiscalYear:String(Y-1),revenue:3.9e11,netIncome:9.7e10,weightedAverageShsOutDil:1.53e10},{fiscalYear:String(Y-2),revenue:3.7e11,netIncome:9.4e10,weightedAverageShsOutDil:1.56e10},{fiscalYear:String(Y-3),revenue:3.6e11,netIncome:9.0e10,weightedAverageShsOutDil:1.6e10}],
 'grades-consensus':[{symbol:'AAPL',strongBuy:5,buy:22,hold:14,sell:2,strongSell:0,consensus:'Buy'}],'price-target-consensus':[{symbol:'AAPL',targetHigh:350,targetLow:200,targetConsensus:275.5,targetMedian:280}],'balance-sheet-statement':[{cashAndCashEquivalents:3e10,totalDebt:1e11}],'analyst-estimates':[{date:`${Y+1}-09-30`,netIncomeAvg:1.1e11,epsAvg:7.4,revenueAvg:4.3e11},{date:`${Y+2}-09-30`,netIncomeAvg:1.2e11,epsAvg:8.1,revenueAvg:4.5e11},{date:`${Y+3}-09-30`,netIncomeAvg:1.3e11,epsAvg:9,revenueAvg:4.8e11}]};
const av={OVERVIEW:{Name:'Broadcom Inc.',Sector:'TECHNOLOGY',Industry:'SEMICONDUCTORS & RELATED DEVICES',Country:'USA',SharesOutstanding:'4700000000',MarketCapitalization:'1600000000000',DividendPerShare:'2.36',PayoutRatio:'0.8',PercentInsiders:'2.1',AnalystTargetPrice:'410',AnalystRatingStrongBuy:'10',AnalystRatingBuy:'30',AnalystRatingHold:'5',AnalystRatingSell:'2',AnalystRatingStrongSell:'0'},
 GLOBAL_QUOTE:{'Global Quote':{'05. price':'340.5'}},
 INCOME_STATEMENT:{annualReports:[{fiscalDateEnding:Y+'-10-31',totalRevenue:'64000000000',netIncome:'24000000000',operatingIncome:'26000000000'},{fiscalDateEnding:(Y-1)+'-10-31',totalRevenue:'51500000000',netIncome:'5900000000'},{fiscalDateEnding:(Y-2)+'-10-31',totalRevenue:'35800000000',netIncome:'14000000000'},{fiscalDateEnding:(Y-3)+'-10-31',totalRevenue:'33200000000',netIncome:'11500000000'}],quarterlyReports:[]},
 BALANCE_SHEET:{annualReports:[{fiscalDateEnding:Y+'-10-31',cashAndShortTermInvestments:'10000000000',shortLongTermDebtTotal:'65000000000',totalAssets:'170000000000',totalShareholderEquity:'80000000000',commonStockSharesOutstanding:'4700000000'}]},
 EARNINGS_ESTIMATES:{estimates:[]},SYMBOL_SEARCH:{bestMatches:[{'1. symbol':'AVGO','2. name':'Broadcom Inc','4. region':'United States'}]}};

const q4=(d,r,n)=>({fiscalDateEnding:d,totalRevenue:String(r*1e9),netIncome:String(n*1e9)});
if(mode==='avgo'||mode==='avgo2'){
 av.INCOME_STATEMENT={annualReports:[{fiscalDateEnding:'2025-11-02',totalRevenue:'63887000000',netIncome:'23126000000',operatingIncome:'25000000000'},{fiscalDateEnding:'2024-11-03',totalRevenue:'51574000000',netIncome:'5895000000'},{fiscalDateEnding:'2023-10-29',totalRevenue:'35819000000',netIncome:'14082000000'},{fiscalDateEnding:'2022-10-30',totalRevenue:'33203000000',netIncome:'11495000000'}],
  quarterlyReports:[q4('2026-11-01',35.442,15.719),q4('2026-08-02',27.0,11.5),q4('2026-05-03',23.0,9.6),q4('2026-02-01',21.089,8.647),q4('2025-11-02',18.015,8.518),q4('2025-08-03',15.952,4.140),q4('2025-05-04',15.004,4.965),q4('2025-02-02',14.916,5.503)]};
 av.EARNINGS_ESTIMATES={estimates:[{date:'2026-10-31',horizon:'fiscal year',eps_estimate_average:'11.65',revenue_estimate_average:'105980000000'},{date:'2027-10-31',horizon:'next fiscal year',eps_estimate_average:'19.35',revenue_estimate_average:'174880000000'},{date:'2028-10-31',horizon:'fiscal year',eps_estimate_average:'24.6',revenue_estimate_average:'225000000000'},{date:'2026-10-31',horizon:'next fiscal quarter',eps_estimate_average:'3.2'}]};
 av.GLOBAL_QUOTE={'Global Quote':{'05. price':'360.68'}};
 if(mode==='avgo2'){av.EARNINGS_ESTIMATES.estimates=av.EARNINGS_ESTIMATES.estimates.filter(e=>e.date!=='2026-10-31');av.EARNINGS={annualEarnings:[{fiscalDateEnding:'2026-10-31',reportedEPS:'11.72'},{fiscalDateEnding:'2025-10-31',reportedEPS:'6.82'}]};}
}
const numbers={ticker:'MSFT',name:'Microsoft',sector:'other',sectorName:'Information Technology',sectorPE:{value:29.4,source:'https://example.com/pe',period:'Dec 2026'},
 analysts:{rating:'buy',count:52,strongBuy:20,buy:22,hold:9,sell:1,strongSell:0,target:560,targetLow:450,targetHigh:700,date:'Dec 15 2026',source:'https://example.com/an'},history:[{year:Y-3,revenue:211915,netIncome:72361},{year:Y-2,revenue:245122,netIncome:88136},{year:Y-1,revenue:281724,netIncome:101832}],
 fields:{name:{value:'Microsoft Corp',source:'https://example.com/a'},country:{value:'us'},productRevenue:{value:'yes'},biotech:{value:'no'},price:{value:480,period:'today',source:'https://example.com/q'},shares:{value:7450},insiderPct:{value:0.1},revGrowth:{value:15},revGrowth3y:{value:14},profitYears:{value:20},revTTM:{value:293000},revPeak:{value:293000},niTTM:{value:104000},niPeak:{value:104000},ni1:{value:126000},ni2:{value:145000},ni3:{value:165000},eps1:{value:16.9},eps2:{value:19.5},eps3:{value:22.1},rev2:{value:370000},dilution:{value:-0.5},cash:{value:80000},debt:{value:60000},bogus:{value:1},price2:{value:'javascript:alert(1)'}},notes:'הכול בדולרים'};
const answers={ticker:mode==='mismatch'?'AAPL':'MSFT',answers:{oneTime:{a:'yes',why:'ללא חד פעמיים',source:'https://example.com/n'},noDependence:{a:'yes'},aiSafe:{a:'unknown'},founderStays:{a:'yes'},cyclical:{a:'yes'},fcNotWorse:{a:'yes'},predictable:{a:'yes'},noJump:{a:'yes'},noDivTrap:{a:'yes'},leader:{a:'yes'},momentum:{a:'yes'},competence:{a:'yes'},evil:{a:'yes'}}};
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://neriatsaf.github.io/stock-analyze/',beforeParse(w){w.addEventListener('error',e=>errs.push(e.message));
 w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};
 w.__t=[];w.fetch=async (u,o)=>{if(mode==='stopprov'){await new Promise((res,rej)=>{const t=setTimeout(res,800);o&&o.signal&&o.signal.addEventListener('abort',()=>{clearTimeout(t);rej(new w.DOMException('aborted','AbortError'));});});}if(/alphavantage/.test(u))w.__t.push(Date.now());urls.push(u.replace(/apikey=[^&]+/,'apikey=***'));if(mode==='fail')throw new w.TypeError('Failed to fetch');
  if(/alphavantage/.test(u)){const fn=u.match(/function=([A-Z_]+)/)[1]; if(mode==='p402lim') return {ok:true,status:200,json:async()=>({Information:'Thank you for using Alpha Vantage! Our standard API rate limit is 25 requests per day. Please subscribe to any of our premium plans'})};
  if(mode==='p402daily') return {ok:true,status:200,json:async()=>({Information:'Thank you for using Alpha Vantage! You have reached the daily limit for free API requests. Please visit https://www.alphavantage.co/premium/ to upgrade.'})};
  if(mode==='p402empty') return {ok:true,status:200,json:async()=>({})};
  if(mode==='p402burst' && fn==='OVERVIEW' && !w.__b){w.__b=1;return {ok:true,status:200,json:async()=>({Information:'Please consider spreading out your free API requests more sparingly (1 request per second).'})};}
  const PREM={Information:'Thank you for using Alpha Vantage! This is a premium endpoint. You may subscribe to any of the premium plans at https://www.alphavantage.co/premium/ to instantly unlock all premium endpoints'};
  if((mode==='p402ovprem'||mode==='avgo'||mode==='avgo2') && fn==='OVERVIEW') return {ok:true,status:200,json:async()=>PREM};
  if(mode==='p402incprem' && fn==='INCOME_STATEMENT') return {ok:true,status:200,json:async()=>PREM};
  if(mode==='p402noquote' && fn==='GLOBAL_QUOTE') return {ok:true,status:200,json:async()=>({Information:'Thank you for using Alpha Vantage! This is a premium endpoint.'})}; return {ok:true,status:200,json:async()=>av[fn]||{}};}
  const ep=u.match(/stable\/([a-z-]+)/)[1];
  if(/^p402|^avgo/.test(mode) && /symbol=AVGO/.test(u) && ['income-statement','balance-sheet-statement','grades-consensus','price-target-consensus','analyst-estimates','shares-float'].includes(ep)) return {ok:false,status:402,json:async()=>({})};
  if(ep==='profile'&&/symbol=AVGO/.test(u)) return {ok:true,status:200,json:async()=>[{companyName:'Broadcom Inc.',price:360.68,marketCap:1.7218e12,country:'US',sector:'Technology',industry:'Semiconductors'}]};
  return {ok:true,status:200,json:async()=>fmp[ep]};};
 if(mode==='migrate'){w.localStorage.setItem('sa.key','OLDkey1234OLDkey1234OLDk');w.localStorage.setItem('sa.prov','fmp');}
 const sample={limits:async()=>({webSearch:true}),json:async(p)=>{ if(mode==='denied'){const e=new Error('x');e.code='not_granted';throw e;} if(mode==='rate'){const e=new Error('x');e.code='rate_limited';throw e;}
   if(mode==='nf') return {error:'not_found'}; await new Promise(r=>setTimeout(r,20)); if(/^stop/.test(mode)) await new Promise(r=>setTimeout(r,mode==='stopdeep'&&!/comprehensive/.test(p)?20:600)); if(/comprehensive investment analysis/.test(p)){w.__deepP=p; if(mode==='deepfail') throw new Error('x'); return {ticker:'MSFT',sections:[{id:'business',text:'מיקרוסופט מוכרת תוכנה וענן <b>x</b> לעסקים, וכ־40% מההכנסות מגיעות מ־Azure.'},{id:'risks',text:'תחרות בענן.'},{id:'bogus',text:'x'}],sources:[{title:'דוח שנתי',url:'https://example.com/10k'},{title:'bad',url:'javascript:alert(1)'}]};} return /judge every statement/i.test(p)?answers:numbers;}};
 if(['claude','denied','rate','nf','mismatch','deepfail','stopclaude','stopdeep'].includes(mode)) w.claude={use:async()=>sample};
 if(mode==='none') w.claude={use:async()=>null};
}});
const w=dom.window,d=w.document,$=id=>d.getElementById(id);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const go=async q=>{$('q').value=q;$('goForm').dispatchEvent(new w.Event('submit',{cancelable:true}));await wait(250);};
const rep=()=>({verdict:(d.querySelector('#report .verdict')||{}).textContent,title:(d.querySelector('#report h2')||{}).textContent,tick:(d.querySelector('#report .tick')||{}).textContent,charts:d.querySelectorAll('#report .chart').length,svgRects:d.querySelectorAll('#report .cols rect').length,notes:[...d.querySelectorAll('#report .note')].map(e=>e.textContent),empty:(d.querySelector('#report .empty')||{}).textContent});
(async()=>{
 await wait(200);
 console.log('MODE',mode,'| intro:',$('goIntro').textContent.slice(0,50),'| btn disabled:',$('goBtn').disabled,'| keyBox hidden:',$('keyBox').hidden,'| editDet open:',$('editDet').open);
 console.log(' empty:',rep().empty);
 if(/^stop/.test(mode)){
  if(mode==='stopprov'){w.localStorage.setItem('sa.key.fmp','fmpKEY1234fmpKEY1234igP5');}
  await go(mode==='stopprov'?'AAPL':'מיקרוסופט'); await wait(mode==='stopdeep'?200:100);
  console.log(' during: go hidden',$('goBtn').hidden,'stop hidden',$('stopBtn').hidden,'| deepStop',!!$('deepStop'),'| msg',$('goMsg').textContent.slice(0,60));
  if(mode==='stopdeep') $('deepStop').click(); else $('stopBtn').click();
  console.log(' after stop: go hidden',$('goBtn').hidden,'stop hidden',$('stopBtn').hidden,'| msg',$('goMsg').textContent,'| deep',!!d.querySelector('#report .deep'));
  await wait(1500); console.log(' later: msg',$('goMsg').textContent.slice(0,80),'| report title',(d.querySelector('#report h2')||{}).textContent,'| deep',!!d.querySelector('#report .deep'));
  if(mode==='stopprov'){w.fetch0=1;} await go('מיקרוסופט'); await wait(mode==='stopprov'?1500:1500); console.log(' new search: msg',$('goMsg').textContent.slice(0,80),'| title',(d.querySelector('#report h2')||{}).textContent);
 } else if(/^p402|^migrate|^avgo/.test(mode)){
  if(mode!=='migrate') w.localStorage.setItem('sa.key.fmp','fmpKEY1234fmpKEY1234igP5');
  if(mode!=='p402') w.localStorage.setItem('sa.key.av','avKEY12345avKEY123av');
  w.eval('showKeySaved()'); console.log(' keySaved text:',$('keySaved').textContent.trim(),'| keyBox hidden',$('keyBox').hidden);
  urls.length=0; await go('AVGO'); await wait(mode==='p402'?0:9000);
  if(/^avgo/.test(mode)){const R=d.querySelector('#report');const A=R.querySelector('.analysts');console.log(' NA:',[...R.querySelectorAll('table.stack td.st')].filter(t=>!/s-(pass|border|fail)/.test(t.className)).map(t=>t.parentElement).map(t=>t.firstElementChild.textContent).join(' ; '));console.log(' notes:',[...R.querySelectorAll('.notes li, .note, .box p')].map(x=>x.textContent).filter(t=>/שאלות|מצב הבדיקות|גרסה/.test(t)).join(' || ').slice(0,900));console.log(' AN:',A?A.textContent.replace(/\s+/g,' ').trim():'NONE');console.log(' chart:',[...R.querySelectorAll('.cols rect title')].map(t=>t.textContent).join(' , '));console.log(' lead:',R.querySelector('.lead').textContent);console.log(' why:',[...R.querySelectorAll('.why li')].map(l=>l.textContent).join(' || '));console.log(' kpis:',[...R.querySelectorAll('.kpi')].map(k=>k.textContent.replace(/\s+/g,' ').trim()).join(' | '));
   console.log(' CHECKS:\n   '+[...R.querySelectorAll('.ckl li')].map(l=>l.querySelector('.dot').className.replace('dot d-','')+' | '+[...l.children].slice(1).map(c=>c.textContent).join(' | ')).join('\n   '));console.log(' ckl html sample:',R.querySelector('.ckl li').innerHTML.slice(0,300));console.log(' qline:',(R.querySelector('.ckl + p')||{}).textContent);
   console.log(' risks:',[...R.querySelectorAll('.lists li')].map(l=>l.textContent).join(' || '));console.log(' srcs:',[...$('srcList').children].map(l=>l.textContent).filter(t=>/רווח|הערכה/.test(t)).join(' | '));console.log(' f-ni1',$('f-ni1').value,'niTTM',$('f-niTTM').value,'eps1',$('f-eps1').value,'g3',$('f-revGrowth3y').value);
  } console.log(' msg1:',$('goMsg').textContent,'| btns:',[...d.querySelectorAll('#goMsg .pick')].map(b=>b.textContent).join('/'),'| urls:',urls.length);
  if(mode==='p402'){
   d.querySelector('#goMsg .pick').click(); console.log(' after btn: prov=',$('prov').value,'keyBox hidden',$('keyBox').hidden,'focus',d.activeElement.id);
   $('apiKey').value='avKEY12345avKEY123av'; urls.length=0; await go('AVGO'); await wait(7000);
   console.log(' msg2:',$('goMsg').textContent); console.log(' rep:',JSON.stringify(rep()));
   const A=d.querySelector('#report .analysts'); console.log(' analysts:', A? A.textContent.replace(/\s+/g,' ').trim().slice(0,120):'NONE');
   console.log(' keys:',w.localStorage.getItem('sa.key.fmp'),w.localStorage.getItem('sa.key.av'),'| keySaved:',$('keySaved').textContent.trim(),'| urls:',urls.map(u=>u.replace(/https:\/\/[^/]+\//,'').slice(0,40)).join(' , '));
   console.log(' srcs:',[...$('srcList').children].map(l=>l.textContent).slice(0,3).join(' | '));
   urls.length=0; await go('Broadcom'); await wait(7000); console.log(' msg3 (saved both):',$('goMsg').textContent.slice(0,140),'| calls fmp/av',urls.filter(u=>/financialmodeling/.test(u)).length,urls.filter(u=>/alphavantage/.test(u)).length);
   urls.length=0; await go('AAPL'); await wait(200); console.log(' AAPL via:',$('goMsg').textContent.slice(0,90),'| av calls',urls.filter(u=>/alphavantage/.test(u)).length);
   $('keyDel').click(); console.log(' after del:',w.localStorage.getItem('sa.key.fmp'),w.localStorage.getItem('sa.key.av'),$('goMsg').textContent);
  }
  if(/p402(daily|empty|burst|noquote|ovprem|incprem)/.test(mode)){ console.log(' srcs:',[...$('srcList').children].map(l=>l.textContent).filter(t=>/פרטי|דולג|מקור הנתונים|סקטור/.test(t)).join(' | ')); console.log(' keyBox hidden',$('keyBox').hidden,'| keySaved shown',!$('keySaved').hidden,'| rep:',JSON.stringify(rep()).slice(0,160)); }
  if(mode==='migrate'){ console.log(' migrated:',w.localStorage.getItem('sa.key'),w.localStorage.getItem('sa.key.fmp'),w.localStorage.getItem('sa.key.av')); await go('AAPL'); await wait(200); console.log(' msg:',$('goMsg').textContent.slice(0,80)); }
 } else if(mode==='prov'||mode==='fail'){
  await go('apple'); console.log(' nokey msg:',$('goMsg').textContent);
  $('apiKey').value='https://financialmodelingprep.com/stable/profile?symbol=AAPL&apikey=abcdEFGH1234abcdEFGH1234abcdWXYZ please'; await go('apple');
  console.log(' msg:',$('goMsg').textContent); console.log(' rep:',JSON.stringify(rep())); const A=d.querySelector('#report .analysts'); console.log(' analysts:', A? A.textContent.replace(/\s+/g,' ').trim().slice(0,260):'NONE', '| segs:', A? A.querySelectorAll('.an-bar i').length:0); console.log(' demos visible:', !$('demos').hidden || !!d.querySelector('.or'));
  console.log(' saved key:',[w.localStorage.getItem('sa.key'),w.localStorage.getItem('sa.key.fmp'),w.localStorage.getItem('sa.key.av')].join('/'),'keySaved shown:',!$('keySaved').hidden,'| urls:',urls.slice(0,3).join(' , '));
  console.log(' srcs:',[...$('srcList').children].map(l=>l.textContent).join(' | '));
  if(mode==='prov'){
   urls.length=0; await go('אינטל'); await wait(200); console.log(' heb intc msg:',$('goMsg').textContent.slice(0,80),'| search calls:',urls.filter(u=>/search/.test(u)).length,'| symbol:',(urls.find(u=>/profile/.test(u))||'').match(/symbol=([^&]+)/)?.[1]);
   await go('בלבלה'); console.log(' heb unknown:',$('goMsg').textContent);
   await go('מור'); console.log(' heb picks:',[...d.querySelectorAll('#goMsg .pick')].map(b=>b.textContent).join(' / '));
   urls.length=0; const b=d.querySelector('#goMsg .pick'); b.click(); await wait(400); console.log(' after pick:',$('goMsg').textContent.slice(0,70),'| q now:',$('q').value);
   fmp['search-name']=[{symbol:'DAL',name:'Delta Air Lines, Inc.',exchange:'NYSE',currency:'USD'},{symbol:'DLA',name:'Delta Apparel, Inc.',exchange:'AMEX',currency:'USD'}];
   await go('Delta'); console.log(' en picks:',[...d.querySelectorAll('#goMsg .pick')].map(b=>b.textContent).join(' / '),'| lead:',d.querySelector('#goMsg span')?.textContent);
   console.log(' typeLine:',$('typeLine').textContent);
  }
  if(mode==='prov'){ $('keyDel').click(); console.log(' after del key:',[w.localStorage.getItem('sa.key'),w.localStorage.getItem('sa.key.fmp'),w.localStorage.getItem('sa.key.av')].join('/'),'keyBox shown:',!$('keyBox').hidden); }
 } else if(mode==='none'){ console.log(' (none)'); }
 else {
  await go('מיקרוסופט'); await wait(300);
  console.log(' msg:',$('goMsg').textContent); console.log(' rep:',JSON.stringify(rep())); const A=d.querySelector('#report .analysts'); console.log(' analysts:', A? A.textContent.replace(/\s+/g,' ').trim().slice(0,260):'NONE', '| segs:', A? A.querySelectorAll('.an-bar i').length:0); console.log(' demos visible:', !$('demos').hidden || !!d.querySelector('.or'));
  console.log(' sector:',$('f-sectorMult').value,'| ticker:',$('ticker').value,'| est marks:',d.querySelectorAll('.q.est').length,'| bogus field?',!!$('f-bogus'));
  console.log(' srcs:',$('srcList').children.length,[...$('srcList').querySelectorAll('a')].map(a=>a.href).slice(0,3).join(' '));
  {const D0=d.querySelector('#report .deep'); console.log(' deep now:',D0?D0.textContent.replace(/\s+/g,' ').trim().slice(0,120):'NONE'); await wait(300); const D=d.querySelector('#report .deep'); console.log(' deep after:',D?D.innerHTML.replace(/\s+/g,' ').slice(0,900):'NONE'); console.log(' deep facts:',(w.__deepP||'').match(/\{"name".{0,300}/)?.[0]); console.log(' msg after deep:',$('goMsg').textContent.slice(0,200)); console.log(' src whys:',[...$('srcList').querySelectorAll('.w')].map(x=>x.textContent).slice(0,3).join(' | '));}
  if(mode==='claude'){
   $('f-price').value='300'; $('f-price').dispatchEvent(new w.Event('input',{bubbles:true})); console.log(' edit price 300 ->',rep().verdict, d.querySelector('#report .kpi b').textContent);
   d.querySelector('[data-demo="DEMO-G"]').click(); console.log(' demo G:',JSON.stringify(rep()),'| srcDet hidden:',$('srcDet').hidden,'| est:',d.querySelectorAll('.q.est').length);
   d.querySelector('[data-demo="DEMO-S"]').click(); console.log(' demo S:',JSON.stringify(rep()));
   d.querySelector('[data-demo="DEMO-V"]').click(); console.log(' demo V:',JSON.stringify(rep()));
   $('clearBtn').click(); console.log(' cleared:',JSON.stringify(rep()));
  }
 }
 if(w.__t.length>1){const g=w.__t.slice(1).map((t,i)=>t-w.__t[i]);console.log(' min AV gap ms',Math.min(...g));}
 console.log(' ERRORS',errs);
})();
