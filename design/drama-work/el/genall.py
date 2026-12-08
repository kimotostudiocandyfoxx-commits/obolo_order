import json,urllib.request,subprocess,hashlib,os,sys,difflib,shutil,time,concurrent.futures as cf
S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
sys.path.insert(0,S+'/vqa'); from auditlib import asr,norm
from tags import T
SAY={}
for d,f,e in [('mk10','gen_p1_vo.py','def tts1'),('mk9','gen_p2_vo.py','def tts')]:
    src=open(f'{S}/{d}/{f}').read(); ns={}; exec(src[src.index('def say'):src.index(e)],ns); SAY[d]=ns['say']
V={'A':'pqHfZKP75CvOlQylNhV4','B':'nPczCjzI2devNBz1zQrb','C':'JBFqnCBsd6RMkjVDRZzb','K':'N2lVS1w4EtoT3dr4eOWO','N5':'TX3LPaxmHKxFdv7VOQHJ','R':'EXAVITQu4vr4xnSDxMaL','Rn':'EXAVITQu4vr4xnSDxMaL','M':'pFZP5JQG7iQjIQuC4Bku','MS':'pFZP5JQG7iQjIQuC4Bku','S':'bIHbv24MWmeRgasZH58o','SN':'bIHbv24MWmeRgasZH58o','Y':'cgSgspJ2msm6clMCkdW9','T':'cjVigY5qzO86Huf0OWal','FA':'FGY2WhTYpPnrIDTdsKH5','FB':'XrExE9yKIg1WjnnlVkGX'}
FX={'Rn':'aecho=0.8:0.5:40:0.25,lowpass=f=6500,volume=0.95','K':'aecho=0.8:0.6:60|120:0.25|0.15','MS':'highpass=f=300,lowpass=f=4500'}
TRIM='silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
L=json.load(open('lines.json')); os.makedirs('raw',exist_ok=True)
def key(sp,tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
def tts(text,vid,out,seed):
    body=json.dumps({'text':text,'model_id':'eleven_v4','language_code':'ja','seed':seed}).encode()
    rq=urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128',body,{'xi-api-key':'x','Content-Type':'application/json'})
    for a in range(5):
        try: open(out,'wb').write(urllib.request.urlopen(rq,timeout=180).read()); return
        except urllib.error.HTTPError as e:
            b=e.read()
            if e.code==429: time.sleep(3); continue
            raise RuntimeError(b[:200])
def one(i):
    d,sp,tx=L[i]; spoken=SAY[d](tx); best=None
    for s in range(3):
        o=f'raw/{i}_{s}.mp3'
        if not os.path.exists(o):
            try: tts(f'[{T[i]}] {spoken}',V[sp],o,200+s)
            except Exception as e: print(i,'ERR',e); return (i,None)
        a=asr(o); sc=difflib.SequenceMatcher(None,norm(spoken),norm(a)).ratio()
        if best is None or sc>best[0]: best=(sc,o,a)
        if sc>=0.86: break
    return (i,best)
idx=sys.argv[1:] and [int(x) for x in sys.argv[1:]] or range(len(L))
with cf.ThreadPoolExecutor(2) as ex: res=list(ex.map(one,idx))
log=json.load(open('genall_log.json')) if os.path.exists('genall_log.json') else {}
for i,b in res:
    if b: log[str(i)]=b
json.dump(log,open('genall_log.json','w'),ensure_ascii=False,indent=1)
for i,b in res:
    if not b or b[0]<0.86: print('LOW',i,L[i][1],L[i][2],b and (round(b[0],2),b[2]))
print('done',len(res))
