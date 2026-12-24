import json,random,os,sys
src=sys.argv[1]; out=sys.argv[2]
random.seed(3)
lst=json.load(open(src+'/_list.json')); tick=lst[1:]
os.makedirs(out,exist_ok=True)
spy=json.load(open(src+'/SPY.json')); json.dump(spy,open(out+'/SPY.json','w'))
months=sorted(spy)
# end some series early (delist) for 30 tickers
ends={t:random.choice(months[40:140]) for t in random.sample(tick,30)}
for t in tick:
    m=json.load(open(f'{src}/{t}.json'))
    if t in ends: m={k:v for k,v in m.items() if k<=ends[t]}
    json.dump(m,open(f'{out}/{t}.json','w'))
mem={}
cur=set(random.sample(tick,150))
for ym in months:
    cur={t for t in cur if t not in ends or ym<=ends[t]}
    out_=random.sample(sorted(cur),2); cur-=set(out_)
    pool=[t for t in tick if t not in cur and (t not in ends or ym<ends[t])]
    cur|=set(random.sample(pool,min(len(pool),150-len(cur))))
    mem[ym]=sorted(cur)
json.dump({'months':mem},open(out+'/members.json','w'))
