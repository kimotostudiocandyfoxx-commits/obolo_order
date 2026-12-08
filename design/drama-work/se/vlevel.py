import json,subprocess,numpy as np,collections,sys
S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
def load(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar','16000','-f','s16le','-'],capture_output=True).stdout
    return np.frombuffer(raw,np.int16).astype(np.float32)/32768
def act_db(x):
    f=320; n=len(x)//f
    if n==0: return -90
    e=np.sqrt((x[:n*f].reshape(n,f)**2).mean(1))+1e-9; db=20*np.log10(e); thr=db.max()-25
    return float(10*np.log10((10**(db[db>thr]/10)).mean()))
def measure():
    res={}
    for b in ['mk10','mk9']:
        idx=json.load(open(f'{S}/{b}/vo/index.json')); per=collections.defaultdict(list)
        for k,v in idx.items(): per[v['sp']].append(act_db(load(f'{S}/{b}/vo/{k}.wav')))
        if b=='mk9':
            import os
            for k,v in idx.items():
                if v['sp']=='M' and os.path.exists(f'{S}/mk9/vo_demon/{k}.wav'): per['M_demon'].append(act_db(load(f'{S}/mk9/vo_demon/{k}.wav')))
        res[b]={sp:round(float(np.median(l)),1) for sp,l in per.items()}
    return res
if __name__=='__main__':
    r=measure(); print(json.dumps(r))
    allv=[v for d in r.values() for v in d.values()]; T=-20.0
    G={b:{sp:round(T-v,1) for sp,v in d.items()} for b,d in r.items()}
    json.dump(G,open(S+'/se/vgain.json','w'),indent=1); json.dump(r,open(S+'/se/vlevel_raw.json','w')); print('target',T,G)
