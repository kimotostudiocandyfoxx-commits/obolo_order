import json,subprocess,os,shutil,hashlib
S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
FX={'Rn':'aecho=0.8:0.5:40:0.25,lowpass=f=6500,volume=0.95','K':'aecho=0.8:0.6:60|120:0.25|0.15','MS':'highpass=f=300,lowpass=f=4500'}
TRIM='silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
def key(sp,tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
L=json.load(open('lines.json')); log=json.load(open('genall_log.json'))
for d in ['mk9','mk10']: os.makedirs(f'{S}/{d}/vo_bak_gem',exist_ok=True)
for i,(d,sp,tx) in enumerate(L):
    k=key(sp,tx); dst=f'{S}/{d}/vo/{k}.wav'; b=f'{S}/{d}/vo_bak_gem/{k}.wav'
    if os.path.exists(dst) and not os.path.exists(b): shutil.copy(dst,b)
    fx=(FX[sp]+',' if sp in FX else '')+TRIM+(',acompressor=threshold=-28dB:ratio=3:attack=5:release=80,loudnorm=I=-21:TP=-2' if sp in FX else '')
    subprocess.run(['ffmpeg','-v','error','-y','-i',log[str(i)][1],'-af',fx,'-ac','1','-ar','44100',dst],check=True)
for d in ['mk9','mk10']:
    p=f'{S}/{d}/vo/index.json'; idx=json.load(open(p))
    for k in idx:
        f=f'{S}/{d}/vo/{k}.wav'
        if os.path.exists(f): idx[k]['dur']=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout)
    json.dump(idx,open(p,'w'),ensure_ascii=False,indent=1)
print('ok',len(L))
