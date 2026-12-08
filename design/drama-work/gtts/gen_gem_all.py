# Regenerate every non-Mikie voice line with Gemini TTS (ASR-checked), in place, keeping each character's post FX.
import sys, json, hashlib, subprocess, os, difflib, re, concurrent.futures as cf, numpy as np
S = '/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
sys.path.insert(0, S + '/gtts'); from gtts import gtts
import sherpa_onnx
M_ = S + '/asr/sherpa-onnx-zipformer-ja-reazonspeech-2024-08-01/'
rec = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=M_+'encoder-epoch-99-avg-1.int8.onnx', decoder=M_+'decoder-epoch-99-avg-1.int8.onnx', joiner=M_+'joiner-epoch-99-avg-1.int8.onnx', tokens=M_+'tokens.txt', num_threads=2)
def asr(p):
    raw = subprocess.run(['ffmpeg','-v','error','-i',p,'-af','loudnorm,adelay=500,apad=pad_dur=0.5','-ac','1','-ar','16000','-f','s16le','-'],capture_output=True).stdout
    x = np.frombuffer(raw, np.int16).astype(np.float32)/32768; s = rec.create_stream(); s.accept_waveform(16000, x); rec.decode_stream(s); return s.result.text
def norm(t): return re.sub(r'[\s…、。！？!?「」『』"“”・〜ー\-（）()　]', '', t)
def key(sp, tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
DEMON = '[0]asplit=3[a][b][c];[a]rubberband=pitch=0.80[m];[b]rubberband=pitch=0.5,volume=0.7[o];[c]rubberband=pitch=0.667,volume=0.3[f];[m][o][f]amix=inputs=3:normalize=0,aecho=0.8:0.6:70|140:0.35|0.25,highpass=f=60,alimiter=limit=0.9'
TRIM = ',silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
ANGRY = '怒鳴るように、激しく怒って。'
P2 = dict(board=S+'/mk9', mod='p2_board', voice={
    'A': ('Algenib', '70代の厳格で威圧的な年配の男性審査員。低くドスのきいた、しわがれた渋い声で。', '[0]rubberband=pitch=0.92'),
    'B': ('Charon', '50代の男性プロデューサー。低く太い中年男性の声で、気さくに。', '[0]rubberband=pitch=0.94'),
    'C': ('Alnilam', '番組の司会も兼ねる70代の年配の男性審査員。低く、少ししゃがれた年配の男性の声で。', '[0]rubberband=pitch=0.90'),
    'R': ('Leda', '20歳の女性オーディション参加者。明るく必死で、まっすぐな声で。', '[0]anull'),
    'Rn': ('Leda', '20歳の女性の心の声。小さく、独り言のように、静かに。', '[0]aecho=0.8:0.5:40:0.25,lowpass=f=6500,volume=0.95'),
    'N5': ('Umbriel', '20歳の男性アイドル候補。爽やかで自信のある声で。', '[0]anull'),
    'M': ('Vindemiatrix', '98歳の上品なおばあちゃんだが、圧倒的な迫力と威厳がある。低く、太く、腹から響く堂々とした声で、ゆっくりと。ささやかない。', '[0]rubberband=pitch=0.88'),
    'S': ('Achird', '17歳の男子高校生。自然体で、少しだるそうだが素直な声で。', '[0]anull'),
    'K': ('Enceladus', '謎めいた門番の男性。低く、静かで、少し寂しげに、ゆっくりと。', '[0]aecho=0.8:0.6:60|120:0.25|0.15')},
    angry=('A', {'なにをしている', 'ふざけるのも', 'そんな屁理屈'}))
P1 = dict(board=S+'/mk10', mod='p1_board', voice={
    'S': ('Achird', '17歳の男子高校生。自然体で、少しだるそうだが素直な声で。', '[0]anull'),
    'SN': ('Achird', '17歳の男子高校生が、自分の物語を振り返るナレーション。落ち着いて、少し淡々と。', '[0]anull'),
    'Y': ('Zephyr', '17歳の女子高校生。明るくて、ちょっと生意気な声で。', '[0]anull'),
    'T': ('Orus', '40代の男性教師。普通の落ち着いた口調で。', '[0]anull'),
    'FA': ('Despina', '17歳の女子高校生。テンションが高く、はしゃいだ声で。', '[0]anull'),
    'FB': ('Callirrhoe', '17歳の女子高校生。軽いノリで、少しからかうように。', '[0]anull'),
    'MS': ('Vindemiatrix', '98歳の上品なおばあちゃん。イヤホン越しの通信で、穏やかでかすれた、年老いた声で、ゆっくり、静かに。', '[0]highpass=f=300,lowpass=f=4500')},
    angry=(None, set()))
def run(cfg):
    sys.path.insert(0, cfg['board']); src = open(cfg['board'] + ('/gen_p2_vo.py' if cfg['mod'] == 'p2_board' else '/gen_p1_vo.py')).read()
    ns = {}; exec(src[src.index('def say'):src.index('def tts' if cfg['mod'] == 'p2_board' else 'def tts1')], ns); say = ns['say']
    B = __import__(cfg['mod']).B; idx = json.load(open(cfg['board'] + '/vo/index.json'))
    jobs = []
    for bt in B:
        for sp, tx in bt['lines']:
            if sp in cfg['voice'] and (not os.environ.get('ONLY_SP') or sp in os.environ['ONLY_SP'].split(',')) and not (os.environ.get('ONLY_MISSING') == '1' and os.path.exists(cfg['board'] + f'/vo/{key(sp, tx)}.wav')): jobs.append((sp, tx))
    jobs = list(dict.fromkeys(jobs)); tmp = cfg['board'] + '/vo_gem_tmp'; os.makedirs(tmp, exist_ok=True); log = []
    def one(j):
        sp, tx = j; v, st, fx = cfg['voice'][sp]; k = key(sp, tx)
        if cfg['angry'][0] == sp and any(tx.startswith(a) for a in cfg['angry'][1]): st += ANGRY
        spoken = say(tx); best = None
        for a in range(4):
            raw = f'{tmp}/{k}.{a}.raw.wav'
            try: gtts(spoken, v, st, raw)
            except Exception as e: log.append((k, tx, 'ERR', str(e)[:80])); continue
            r = asr(raw); sc = difflib.SequenceMatcher(None, norm(spoken), norm(r)).ratio()
            if best is None or sc > best[0]: best = (sc, raw, r)
            if sc >= 0.86: break
        if best is None: return
        out = cfg['board'] + f'/vo/{k}.wav'
        subprocess.run(['ffmpeg','-v','error','-y','-i',best[1],'-filter_complex',fx + TRIM,'-ac','1','-ar','44100',out], check=True)
        log.append((k, tx, round(best[0], 2), best[2]))
    with cf.ThreadPoolExecutor(4) as ex: list(ex.map(one, jobs))
    for k in [k for k in idx if os.path.exists(cfg['board'] + f'/vo/{k}.wav')]: idx[k]['dur'] = float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',cfg['board'] + f'/vo/{k}.wav'],capture_output=True,text=True).stdout)
    json.dump(idx, open(cfg['board'] + '/vo/index.json', 'w'), ensure_ascii=False, indent=1)
    json.dump(log, open(cfg['board'] + '/vo_gem_log.json', 'w'), ensure_ascii=False, indent=1)
    low = [l for l in log if l[2] == 'ERR' or l[2] < 0.86]
    print(cfg['mod'], 'lines', len(jobs), 'low/err', len(low))
    for l in low: print('  ', l)
run(P2 if sys.argv[1] == 'p2' else P1)
