# usage: python3 regen_mi.py jobs.json  jobs:[{text,tag,ctx,note,old_score}]  Fish clone, judge-picked; writes vo_pre_tail_bak then caller runs mi_tail.py
import json,subprocess,os,sys,difflib,shutil,concurrent.futures as cf
S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
sys.path.insert(0,S+'/mk10'); src=open(S+'/mk10/gen_p1_vo.py').read(); exec(src.split('oldby = {}')[0])
sys.path.insert(0,S+'/vqa'); from auditlib import asr,norm,key,judge
H=S+'/mk10'; tmp=S+'/vqa/tmpmi'; os.makedirs(tmp,exist_ok=True)
N=int(os.environ.get('N','6'))
def one(j):
    tx=j['text']; k=key('Mi',tx)
    body=say(tx).replace('……','、').lstrip('、').replace('"','「',1).replace('"','」',1).replace('"','「',1).replace('"','」',1)
    def mk(a):
        raw=f'{tmp}/{k}.{a}.raw.wav'; out=f'{tmp}/{k}.{a}.wav'
        try: tts1('Mi',j.get('tag','(calm) ')+body,raw)
        except Exception as e: return None
        subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-af',TRIM+',silenceremove=stop_periods=-1:stop_duration=0.3:stop_threshold=-40dB:stop_silence=0.22','-ac','1','-ar','44100',out],check=True)
        r=asr(out); sc=difflib.SequenceMatcher(None,norm(say(tx)),norm(r)).ratio()
        if sc<0.8: return dict(f=out,asr=r,asr_sc=sc,score=-1,j={})
        jd=judge(out,'Mi',tx,j.get('ctx',''),j.get('note','')); jd2=judge(out,'Mi',tx,j.get('ctx',''),j.get('note','')); jd['score']=((jd.get('score') or 0)+(jd2.get('score') or 0))/2; jd['misread']=jd.get('misread') if jd2.get('misread') else []
        return dict(f=out,asr=r,asr_sc=sc,score=(jd.get('score') or 0)-(1 if jd.get('misread') else 0),j=jd)
    with cf.ThreadPoolExecutor(3) as ex: c=[x for x in ex.map(mk,range(N)) if x]
    if not c: return dict(k=k,text=tx,err=1)
    b=max(c,key=lambda x:(x['score'],x['asr_sc'])); took=b['score']>j.get('old_score',-9)
    if took:
        dst=f'{H}/vo_pre_tail_bak/{k}.wav'; bk=f'{H}/vo_bak_v6_pretail'; os.makedirs(bk,exist_ok=True)
        if os.path.exists(dst) and not os.path.exists(f'{bk}/{k}.wav'): shutil.copy(dst,f'{bk}/{k}.wav')
        shutil.copy(b['f'],dst)
    return dict(k=k,text=tx,took=took,old=j.get('old_score'),best=b['score'],asr=b['asr'],all=[(x['score'],round(x['asr_sc'],2)) for x in c],judge=b['j'])
jobs=json.load(open(sys.argv[1]))
with cf.ThreadPoolExecutor(2) as ex: res=list(ex.map(one,jobs))
json.dump(res,open(sys.argv[1].replace('.json','_res.json'),'w'),ensure_ascii=False,indent=1)
for r in res: print(r.get('k'),r.get('took'),r.get('old'),'->',r.get('best'),r['text'][:25],'|',r.get('asr','')[:25],r.get('all'))
