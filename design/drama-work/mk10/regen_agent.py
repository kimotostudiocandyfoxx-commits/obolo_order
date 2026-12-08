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
k = 'e4662a83fd'; got = None
for i, body in enumerate(['私、エージェントなの。', '私、エージェント、なの。', '私は、エージェントなの。', '私、エージェントなの。', '私、エージェントなの。', '私、エージェント、なの。']):
    raw = f'{H}/vo_mi_new/ag{i}.raw.wav'; tts1('Mi', '(calm) ' + body, raw); out = f'{H}/vo_mi_new/ag{i}.wav'
    subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-af',TRIM+',silenceremove=stop_periods=-1:stop_duration=0.3:stop_threshold=-40dB:stop_silence=0.22','-ac','1','-ar','44100',out], check=True); os.remove(raw)
    pad = out + '.p.wav'; subprocess.run(['ffmpeg','-v','error','-y','-i',out,'-af','loudnorm,adelay=500,apad=pad_dur=0.5',pad], check=True)
    r = asr(pad); print(i, body, r)
    if 'エージェント' in r: got = out; break
if got:
    import shutil; shutil.copy(got, f'{H}/vo/{k}.wav')
    idx[k]['dur'] = float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',got],capture_output=True,text=True).stdout)
    json.dump(idx, open(H + '/vo/index.json', 'w'), ensure_ascii=False, indent=1); print('ok', idx[k])
