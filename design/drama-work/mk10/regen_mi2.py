import json, subprocess, os, sys, concurrent.futures as cf
src = open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_p1_vo.py').read()
exec(src.split('oldby = {}')[0])
import sherpa_onnx, numpy as np
d = S + '/asr/sherpa-onnx-zipformer-ja-reazonspeech-2024-08-01/'
rec = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d+'encoder-epoch-99-avg-1.int8.onnx', decoder=d+'decoder-epoch-99-avg-1.int8.onnx', joiner=d+'joiner-epoch-99-avg-1.int8.onnx', tokens=d+'tokens.txt', num_threads=4, decoding_method='greedy_search')
def asr(p):
    raw = subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar','16000','-f','s16le','-'], capture_output=True).stdout
    x = np.frombuffer(raw, np.int16).astype(np.float32)/32768; x = np.concatenate([x, np.zeros(8000, np.float32)])
    s = rec.create_stream(); s.accept_waveform(16000, x); rec.decode_stream(s); return s.result.text
idx = json.load(open(H + '/vo/index.json'))
os.makedirs(H + '/vo_mi_new', exist_ok=True)
def one(k, tx):
    body = say(tx).replace('……', '、').lstrip('、').replace('"', '「', 1).replace('"', '」', 1).replace('"', '「', 1).replace('"', '」', 1)
    best = None
    for attempt in range(5):
        raw = f'{H}/vo_mi_new/{k}.{attempt}.raw.wav'; tts1('Mi', '(calm) ' + body, raw)
        out = f'{H}/vo_mi_new/{k}.{attempt}.wav'
        subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-af',TRIM+',silenceremove=stop_periods=-1:stop_duration=0.3:stop_threshold=-40dB:stop_silence=0.22','-ac','1','-ar','44100',out], check=True); os.remove(raw)
        r = asr(out)
        plain = ''.join(c for c in tx if c not in '…、。！？"「」 ')
        score = len(r) / max(1, len(plain))
        if best is None or score > best[0]: best = (score, out, r)
        if score > 0.95: break
    return k, best
LOW=['未来は、来るもの','……それ、まずい','……そのジュース','……私は、二番目','……二人']
items = [(k, v['text']) for k, v in idx.items() if v['sp'] == 'Mi' and any(v['text'].startswith(l) for l in LOW)]
with cf.ThreadPoolExecutor(3) as ex:
    res = list(ex.map(lambda a: one(*a), items))
for k, (sc, out, r) in res:
    os.replace(out, f'{H}/vo/{k}.wav')
    idx[k]['dur'] = float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'{H}/vo/{k}.wav'], capture_output=True, text=True).stdout)
    print(f"{sc:.2f} {idx[k]['dur']:.1f}s {idx[k]['text']}\n      -> {r}")
json.dump(idx, open(H + '/vo/index.json', 'w'), ensure_ascii=False, indent=1)
subprocess.run(['rm','-rf',H + '/vo_mi_new'])
