# usage: python3 regen.py jobs.json   jobs: [{part,sp,text,direction,ctx,note}]
import sys,json,os,subprocess,difflib,shutil,concurrent.futures as cf
S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
sys.path.insert(0,S+'/vqa'); sys.path.insert(0,S+'/gtts')
from auditlib import asr,norm,key,judge
from gtts import gtts
src=open(S+'/gtts/gen_gem_all.py').read(); ns={'S':S}
exec(src[src.index('DEMON'):src.index('def run')],ns)
P={'p1':ns['P1'],'p2':ns['P2']}; TRIM=ns['TRIM']
say_src=open(S+'/mk10/gen_p1_vo.py').read(); ns2={}; exec(say_src[say_src.index('def say'):say_src.index('def tts1')],ns2); say=ns2['say']
MODELS=os.environ.get('MODELS','gemini-2.5-pro-preview-tts,gemini-3.8-flash-tts,gemini-2.5-pro-preview-tts,gemini-3.8-flash-tts').split(',')
jobs=json.load(open(sys.argv[1])); tmp=S+'/vqa/tmp'; os.makedirs(tmp,exist_ok=True); res=[]
def one(j):
    cfg=P[j['part']]; v,st,fx=cfg['voice'][j['sp']]; k=key(j['sp'],j['text']); spoken=say(j['text'])
    style=st+(j.get('direction') or '')
    cands=[]
    def mk(i_m):
        i,m=i_m; raw=f'{tmp}/{k}.{i}.raw.wav'; out=f'{tmp}/{k}.{i}.wav'
        try: gtts(spoken,v,style,raw,m)
        except Exception as e: return None
        subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-filter_complex',fx+TRIM,'-ac','1','-ar','44100',out],check=True)
        a=asr(out); sc=difflib.SequenceMatcher(None,norm(spoken),norm(a)).ratio()
        if sc<0.7 or any(w not in a for w in j.get('must',[])): return dict(f=out,m=m,asr=a,asr_sc=sc,score=0,j={})
        jd=judge(out,j['sp'],j['text'],j.get('ctx',''),j.get('note','')); jd2=judge(out,j['sp'],j['text'],j.get('ctx',''),j.get('note','')); jd['score']=((jd.get('score') or 0)+(jd2.get('score') or 0))/2; jd['misread']=jd.get('misread') if jd2.get('misread') else []
        return dict(f=out,m=m,asr=a,asr_sc=sc,score=(jd.get('score') or 0)-(1 if jd.get('misread') else 0),j=jd)
    with cf.ThreadPoolExecutor(4) as ex: cands=[c for c in ex.map(mk,enumerate(MODELS)) if c]
    if not cands: return dict(k=k,text=j['text'],err='nocand')
    best=max(cands,key=lambda c:(c['score'],c['asr_sc']))
    board=cfg['board']; dst=f'{board}/vo/{k}.wav'; old=j.get('old_score',-1)
    if best['score']>old or not os.path.exists(dst):
        if os.path.exists(dst): os.makedirs(f'{board}/vo_bak_v6',exist_ok=True); shutil.copy(dst,f'{board}/vo_bak_v6/{k}.wav') if not os.path.exists(f'{board}/vo_bak_v6/{k}.wav') else None
        shutil.copy(best['f'],dst); took=True
    else: took=False
    return dict(k=k,sp=j['sp'],text=j['text'],took=took,best_score=best['score'],old=old,model=best['m'],asr=best['asr'],judge=best['j'],all=[(c['m'],c['score'],round(c['asr_sc'],2)) for c in cands])
with cf.ThreadPoolExecutor(3) as ex: res=list(ex.map(one,jobs))
for part in ['p1','p2']:
    board=P[part]['board']; idx=json.load(open(board+'/vo/index.json'))
    for j,r in zip(jobs,res):
        if j['part']==part and 'k' in r:
            k=r['k']; idx.setdefault(k,{'sp':j['sp'],'text':j['text']})
            idx[k]['dur']=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'{board}/vo/{k}.wav'],capture_output=True,text=True).stdout)
    json.dump(idx,open(board+'/vo/index.json','w'),ensure_ascii=False,indent=1)
out=sys.argv[1].replace('.json','_res.json'); json.dump(res,open(out,'w'),ensure_ascii=False,indent=1)
for r in res: print(r.get('k'),r.get('took'),r.get('old'),'->',r.get('best_score'),r.get('model'),r.get('text','')[:25],'|',r.get('asr','')[:25],r.get('all'))
