# ElevenLabs + Gemini helpers (keys are injected by the proxy; 'x' is a dummy).
import json, urllib.request, base64, time, subprocess, os
def _req(url, body=None, headers=None, timeout=240):
    h = {'xi-api-key': 'x', 'Content-Type': 'application/json'}; h.update(headers or {})
    rq = urllib.request.Request(url, json.dumps(body).encode() if body is not None else None, h)
    for a in range(5):
        try:
            with urllib.request.urlopen(rq, timeout=timeout) as r: return r.read()
        except urllib.error.HTTPError as e:
            msg = e.read()[:300]
            if e.code in (429, 500, 502, 503) and a < 4: time.sleep(8 * (a + 1)); continue
            raise RuntimeError(f'{e.code} {msg}')
        except Exception as e:
            if a < 4: time.sleep(5); continue
            raise
def tts(text, vid, out, model='eleven_v4', seed=None, stab=None):
    b = {'text': text, 'model_id': model, 'language_code': 'ja'}
    if seed is not None: b['seed'] = seed
    if stab is not None: b['voice_settings'] = {'stability': stab, 'similarity_boost': 0.8}
    open(out, 'wb').write(_req(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_192', b))
    return out
def design(desc, text, outdir, tag):
    d = json.loads(_req('https://api.elevenlabs.io/v1/text-to-voice/design', {'voice_description': desc, 'model_id': 'eleven_ttv_v3', 'text': text, 'guidance_scale': 5}))
    res = []
    for i, p in enumerate(d['previews']):
        o = f'{outdir}/{tag}-p{i}.mp3'; open(o, 'wb').write(base64.b64decode(p['audio_base_64'])); res.append((p['generated_voice_id'], o))
    return res
def create_voice(name, desc, gid):
    d = json.loads(_req('https://api.elevenlabs.io/v1/text-to-voice', {'voice_name': name, 'voice_description': desc, 'generated_voice_id': gid}))
    return d['voice_id']
def sfx(text, out, dur=None, infl=0.4):
    b = {'text': text, 'prompt_influence': infl}
    if dur: b['duration_seconds'] = dur
    open(out, 'wb').write(_req('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_192', b)); return out
def music(prompt, ms, out):
    b = {'prompt': prompt, 'music_length_ms': ms, 'model_id': 'music_v1', 'force_instrumental': True}
    open(out, 'wb').write(_req('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_192', b, timeout=600)); return out
def gemini(parts, model='gemini-3.1-pro-preview', schema=None):
    ps = []
    for p in parts:
        if isinstance(p, str) and os.path.exists(p) and p.endswith(('.mp3', '.wav')):
            ps.append({'inlineData': {'mimeType': 'audio/mpeg' if p.endswith('.mp3') else 'audio/wav', 'data': base64.b64encode(open(p, 'rb').read()).decode()}})
        else: ps.append({'text': p})
    cfg = {'temperature': 0.2}
    if schema: cfg.update({'responseMimeType': 'application/json'})
    body = json.dumps({'contents': [{'parts': ps}], 'generationConfig': cfg}).encode()
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
    for a in range(4):
        try:
            d = json.load(urllib.request.urlopen(urllib.request.Request(url, body, {'Content-Type': 'application/json'}), timeout=300))
            t = ''.join(x.get('text', '') for x in d['candidates'][0]['content']['parts'])
            return json.loads(t) if schema else t
        except Exception as e:
            if a == 3: raise
            time.sleep(6)
JUDGE = ('You are a strict Japanese voice director casting a TV drama. Listen to the audio. Role: {brief} '
         'Intended line (Japanese): 「{line}」. Intended acting: {tag}. '
         'Score 1-10 each: age_fit (does it sound like the role age), gender_fit, acting_fit (matches the intended emotion and the scene), '
         'japanese_native (natural native Japanese, no foreign accent, natural pitch accent), clarity, and overall (would you cast and ship this take in a commercial drama?). '
         'Also give transcript (what you hear, in Japanese), misread (true if any word differs from the intended line or is mispronounced), and note (one short sentence in Japanese). '
         'Reply JSON only: {{"age_fit":n,"gender_fit":n,"acting_fit":n,"japanese_native":n,"clarity":n,"overall":n,"transcript":"","misread":false,"note":""}}')
def judge(path, brief, line, tag):
    return gemini([JUDGE.format(brief=brief, line=line, tag=tag), path], schema=True)
