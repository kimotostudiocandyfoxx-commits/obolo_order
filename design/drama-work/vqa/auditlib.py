import sys, json, os, base64, subprocess, difflib, re, urllib.request, concurrent.futures as cf, numpy as np, hashlib, time
S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
import sherpa_onnx
M_=S+'/asr/sherpa-onnx-zipformer-ja-reazonspeech-2024-08-01/'
rec=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=M_+'encoder-epoch-99-avg-1.int8.onnx',decoder=M_+'decoder-epoch-99-avg-1.int8.onnx',joiner=M_+'joiner-epoch-99-avg-1.int8.onnx',tokens=M_+'tokens.txt',num_threads=2)
def asr(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-af','loudnorm,adelay=500,apad=pad_dur=0.5','-ac','1','-ar','16000','-f','s16le','-'],capture_output=True).stdout
    x=np.frombuffer(raw,np.int16).astype(np.float32)/32768; s=rec.create_stream(); s.accept_waveform(16000,x); rec.decode_stream(s); return s.result.text
def norm(t): return re.sub(r'[\s…、。！？!?「」『』"“”・〜ー\-（）()　]','',t)
def key(sp,tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
WHO={'S':'ソウタ(17歳男子高校生)','SN':'ソウタのナレーション','Y':'ユイ(17歳女子、ソウタの幼なじみ)','T':'担任教師(40代男性)','FA':'ユイの友人A','FB':'ユイの友人B','MS':'MISAKO(98歳の祖母、イヤホン通信)','Mi':'ミキエ(謎の転校生の女子高生、クールでとぼけた)',
 'A':'厳格で威圧的な70代の男性審査員（低い年配の声）','B':'50代の男性プロデューサー（低い中年の声）','C':'司会兼審査員の70代の男性（低い年配の声）','R':'リナ(20歳参加者)','Rn':'リナの心の声','N5':'男性参加者','M':'MISAKO(98歳のおばあちゃん。上品だが、低く太く迫力のある威厳ある声で場を支配する。声が低く力強いのは演出意図どおり)','K':'謎の門番'}
def judge(wav, sp, tx, ctx, note):
    mp3=subprocess.run(['ffmpeg','-v','error','-i',wav,'-ac','1','-ar','22050','-f','mp3','-'],capture_output=True).stdout
    prompt=(f"あなたは日本のアニメ音響監督です。添付音声は広告ドラマのセリフ1本。話者：{WHO.get(sp,sp)}。台本：「{tx}」。場面：{note}。前後の流れ：{ctx}\n"
      "厳しくチェックし、JSONのみで答えて：{\"misread\":[読み間違い・言い間違い・脱字・余計な語],\"accent\":[不自然なアクセントやイントネーション],\"emotion\":\"感情・間の評価と改善点\",\"score\":1-5の総合点(5=放送品質),\"redo\":true/false,\"direction\":\"再収録時の演技指示(日本語、短く)\"}")
    body=json.dumps({"contents":[{"parts":[{"text":prompt},{"inlineData":{"mimeType":"audio/mp3","data":base64.b64encode(mp3).decode()}}]}],"generationConfig":{"responseMimeType":"application/json","temperature":0.2}}).encode()
    url="https://generativelanguage.googleapis.com/v1beta/models/gemini-pro-latest:generateContent"
    for a in range(4):
        try:
            r=json.load(urllib.request.urlopen(urllib.request.Request(url,body,{"Content-Type":"application/json"}),timeout=180))
            return json.loads(r['candidates'][0]['content']['parts'][0]['text'])
        except Exception as e: err=str(e)[:120]; time.sleep(4*(a+1))
    return {'error':err}
def run(part):
    board={'p1':S+'/mk10','p2':S+'/mk9'}[part]; sys.path.insert(0,board)
    B=__import__({'p1':'p1_board','p2':'p2_board'}[part]).B
    seq=[]
    for bt in B:
        for sp,tx in bt['lines']:
            if os.path.exists(f'{board}/vo/{key(sp,tx)}.wav'): seq.append((sp,tx,bt.get('note','')))
    seen=set(); jobs=[]
    for i,(sp,tx,note) in enumerate(seq):
        if (sp,tx) in seen: continue
        seen.add((sp,tx)); ctx=' / '.join(f'{a}:{b}' for a,b,_ in seq[max(0,i-2):i+3])
        jobs.append((sp,tx,note,ctx))
    if os.environ.get('ONLY_K'): jobs=[j for j in jobs if key(j[0],j[1]) in os.environ['ONLY_K'].split(',')]
    def one(j):
        sp,tx,note,ctx=j; k=key(sp,tx); w=f'{board}/vo/{k}.wav'
        a=asr(w); sc=difflib.SequenceMatcher(None,norm(tx),norm(a)).ratio()
        return dict(k=k,sp=sp,text=tx,asr=a,asr_sc=round(sc,2),judge=judge(w,sp,tx,ctx,note))
    with cf.ThreadPoolExecutor(6) as ex: res=list(ex.map(one,jobs))
    out=os.environ.get('OUT',S+f'/vqa/{part}_audit.json'); json.dump(res,open(out,'w'),ensure_ascii=False,indent=1)
    for r in res:
        j=r['judge']; print(r['k'],r['sp'],r['asr_sc'],j.get('score'),'REDO' if j.get('redo') else '',r['text'][:30],'|',r['asr'][:30],'|',j.get('misread'),j.get('direction','')[:60] if isinstance(j.get('direction'),str) else j)
if __name__=="__main__": run(sys.argv[1])
