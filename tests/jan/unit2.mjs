process.env.BT_NO_RUN='1';
const T = await import('/mnt/project-files/technical-analysis/jan/technical-v2.mjs');
const P = await import('/mnt/project-files/technical-analysis/jan/pit.mjs');
let fail=0; const ok=(c,m)=>{console.log(c?'ok  ':'FAIL',m); if(!c) fail++;};
// tie key deterministic and size-free
ok(P.tieKey('AAPL','2020-01')===P.tieKey('AAPL','2020-01') && P.tieKey('AAPL','2020-01')!==P.tieKey('AAPL','2020-02'),'tie key deterministic, changes by month');
ok(P.inPeriod('2021-12',P.DEV) && !P.inPeriod('2022-01',P.DEV) && P.inPeriod('2022-01',P.HOLDOUT),'dev/holdout boundaries');
// membership is respected: build tiny data where only A,B,C... are members
const months=[]; for(let y=2014;y<=2016;y++) for(let m=1;m<=12;m++) months.push(`${y}-${String(m).padStart(2,'0')}`);
const px={SPY:{}}; const names='ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').concat(['AA','BB','CC','DD','EE']);
for(const ym of months){ px.SPY[ym]=100; }
names.forEach((t,k)=>{ px[t]={}; months.forEach((ym,i)=>{ px[t][ym]=100*Math.pow(1+0.001*k,i); }); });
// delisted: ZZ ends at 2015-06
px.ZZ={}; months.forEach((ym,i)=>{ if(ym<='2015-06') px.ZZ[ym]=100; });
const members={}; months.forEach(ym=>{ members[ym]=new Set(names.slice(0,26).concat(ym<='2015-06'?['ZZ']:[])); });
const D=T.build(px,members); D.months.pop();
const res=T.run(D);
ok(res.signals.mom12_1.h1_base.dev.longShort.cost0.n>0,'runs on tiny data');
// non-members AA..EE never enter: their growth is highest; if they entered, Q5 would include them. Check via strat internals is hard; check top quintile return equals members-only expectation
const top=res.signals.mom12_1.h1_base.dev.quintilesExAnn[4];
ok(top < Math.pow(1.026,12)-1+1e-9,'top quintile excludes non-members (AA..EE grow faster)');
console.log('fails',fail);
