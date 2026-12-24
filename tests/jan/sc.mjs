const S = await import('/mnt/project-files/technical-analysis/jan/scores.mjs');
let f=0; const ok=(c,m)=>{console.log(c?'ok  ':'FAIL',m); if(!c) f++;};
// healthy firm
const h={assets:1000,curA:500,curL:200,re:400,opInc:150,eq:600,liab:400};
const z=S.altmanZpp(h,3571); ok(z && Math.abs(z.z-(6.56*0.3+3.26*0.4+6.72*0.15+1.05*1.5))<1e-9 && z.zone==='safe','Z\'\' healthy = '+z.z.toFixed(2));
const d={assets:1000,curA:100,curL:400,re:-500,opInc:-50,eq:50,liab:950}; ok(S.altmanZpp(d,3571).zone==='distress','Z\'\' distressed');
ok(S.altmanZpp(h,6021)===null,'bank excluded'); ok(S.altmanZpp({...h,re:undefined},3571)===null,'missing input -> null');
// Beneish: identical years -> indices 1, TATA from accruals
const y={rev:1000,cogs:600,rec:100,curA:400,ppe:300,assets:1000,dna:50,sga:150,curL:200,ltdNc:200,ni:80,ocf:100};
const m=S.beneishM(y,y,3571); const exp=-4.84+0.92+0.528+0.404+0.892+0.115-0.172+4.679*(-0.02)-0.327;
ok(m && Math.abs(m.m-exp)<1e-9 && m.flag===false,'M identical years = '+m.m.toFixed(3));
const t2={...y,rev:1500,rec:300,ni:200,ocf:20}; ok(S.beneishM(t2,y,3571).flag===true,'M flags fast receivables + accruals');
ok(S.beneishM({...y,sga:undefined},y,3571)===null,'M missing input -> null');
console.log('fails',f);
