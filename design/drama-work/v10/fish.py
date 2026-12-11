# Fish Audio TTS for MIKIE only (reference audio stays in the private scratchpad; key injected by the proxy).
import msgpack, urllib.request, time
REF_TEXT = 'ラーメン週八、IQ十八、所持金六円、レペゼン地球'
def tts(text, ref_wav, out, model='s1', temp=0.7, top_p=0.7):
    body = msgpack.packb({'text': text, 'references': [{'audio': open(ref_wav, 'rb').read(), 'text': REF_TEXT}], 'format': 'wav',
                          'sample_rate': 44100, 'latency': 'normal', 'temperature': temp, 'top_p': top_p})
    rq = urllib.request.Request('https://api.fish.audio/v1/tts', body, {'Authorization': 'Bearer x', 'Content-Type': 'application/msgpack', 'model': model})
    for a in range(6):
        try:
            with urllib.request.urlopen(rq, timeout=180) as r: open(out, 'wb').write(r.read()); return out
        except Exception as e:
            if a == 5: raise
            time.sleep(5 * (a + 1))
