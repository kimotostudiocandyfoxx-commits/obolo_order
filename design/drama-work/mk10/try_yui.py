src=open('regen_mi.py').read().split("idx = json.load")[0]
exec(src)
import hashlib
k=hashlib.md5('Y|え？　コスモス？　何それ'.encode()).hexdigest()[:10]
best=None
for i,t in enumerate(['え、コスモス？ 何それ','えっ、コスモス？ なにそれ','え？ コスモスって、何それ']):
    raw=f'{H}/vo/ty{i}.raw.wav'; tts1('Y',t,raw); out=f'{H}/vo/ty{i}.wav'
    subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-af',TRIM,'-ac','1','-ar','44100',out],check=True); os.remove(raw)
    r=asr(out); print(i,t,'->',r)
    if 'コスモス' in r and best is None: best=out
if best:
    os.replace(best,f'{H}/vo/{k}.wav'); idx=json.load(open(H+'/vo/index.json'))
    idx[k]['dur']=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'{H}/vo/{k}.wav'],capture_output=True,text=True).stdout)
    json.dump(idx,open(H+'/vo/index.json','w'),ensure_ascii=False,indent=1); print('used',best)
for i in range(3):
    try: os.remove(f'{H}/vo/ty{i}.wav')
    except: pass
