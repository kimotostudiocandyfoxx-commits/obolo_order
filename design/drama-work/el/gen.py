import json,urllib.request,subprocess,hashlib,os,sys,difflib,concurrent.futures as cf
S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
sys.path.insert(0,S+'/vqa'); from auditlib import asr,norm
V={'obolo_A_jun':'pqHfZKP75CvOlQylNhV4','obolo_C_akiyoshi':'JBFqnCBsd6RMkjVDRZzb','obolo_M_chieko':'pFZP5JQG7iQjIQuC4Bku','obolo_R_kyoko':'EXAVITQu4vr4xnSDxMaL','obolo_S_sora':'bIHbv24MWmeRgasZH58o','obolo_Y_yui':'cgSgspJ2msm6clMCkdW9'}
def key(sp,tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
L=[('p2','A','obolo_A_jun','なにをしている！　早く歌え！','[furious, shouting] なにをしている！　早く歌え！'),
   ('p2','A','obolo_A_jun','ふざけるのもいい加減にしろ！　みんな、歌もダンスも、朝から晩まで頑張って、努力してきてるんだぞ！',None),
   ('p2','C','obolo_C_akiyoshi','じゃあ我々は一体、なにを審査すれば……','[nervous, bewildered, sweating] じゃあ我々は一体、なにを審査すれば……'),
   ('p2','M','obolo_M_chieko','シー。黙って。……ドロップよ','[low, commanding, slow] シー。[pause] 黙って。[long pause] ……ドロップよ'),
   ('p2','M','obolo_M_chieko','……私が、新時代のアイドルよ','[deep, powerful, dignified] ……私が、新時代のアイドルよ'),
   ('p2','R','obolo_R_kyoko','でも、やっぱり、やりたくないことは、やりたくないです','[trembling, then resolute] でも、やっぱり、やりたくないことは、やりたくないです'),
   ('p1','S','obolo_S_sora','……うん。それは、見ればわかる','[deadpan, flatly] ……うん。[pause] それは、見ればわかる'),
   ('p1','Y','obolo_Y_yui',None,None)]
# fill full texts from boards
def full(part,sp,pref):
    sys.path.insert(0,S+('/mk9' if part=='p2' else '/mk10')); B=__import__('p2_board' if part=='p2' else 'p1_board').B; sys.path.pop(0)
    for bt in B:
        for s,t in bt['lines']:
            if s==sp and t.startswith(pref): return t
L[1]=('p2','A','obolo_A_jun',full('p2','A','ふざけるのも'),None)
yt=full('p1','Y','子どもの時から'); L[7]=('p1','Y','obolo_Y_yui',yt,None)
TAG={1:'[furious, shouting angrily] ',7:'[hesitant, shy, then quietly sincere] '}
os.makedirs('out',exist_ok=True)
def tts(text,vid,out,seed):
    body=json.dumps({'text':text,'model_id':'eleven_v4','language_code':'ja','seed':seed}).encode()
    rq=urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128',body,{'xi-api-key':'x','Content-Type':'application/json'})
    open(out,'wb').write(urllib.request.urlopen(rq,timeout=180).read())
def one(i):
    part,sp,vn,tx,tagged=L[i]; tagged=tagged or TAG.get(i,'')+tx; k=key(sp,tx); best=None
    for s in range(2):
        o=f'out/{i}_{sp}_{s}.mp3'
        if os.path.exists(o) and os.path.getsize(o)>1000: pass
        else:
          try: tts(tagged,V[vn],o,100+s)
          except urllib.error.HTTPError as e: print(i,'ERR',e.read()[:200]); continue
        a=asr(o); sc=difflib.SequenceMatcher(None,norm(tx),norm(a)).ratio()
        if best is None or sc>best[0]: best=(sc,o,a)
    return dict(i=i,part=part,sp=sp,text=tx,k=k,best=best)
with cf.ThreadPoolExecutor(1) as ex: res=list(ex.map(one,range(len(L))))
json.dump(res,open('res.json','w'),ensure_ascii=False,indent=1)
for r in res: print(r['i'],r['sp'],r['best'] and round(r['best'][0],2),r['text'][:20],'|',r['best'] and r['best'][2][:25])
