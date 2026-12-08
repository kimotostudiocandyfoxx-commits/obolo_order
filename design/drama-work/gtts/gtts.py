import json, base64, urllib.request, subprocess, sys, time
def gtts(text, voice, style, out, model='gemini-2.5-pro-preview-tts'):
    prompt = f"{style}\n次の日本語のセリフだけを、書かれた通りに読み上げてください：\n{text}" if not model.startswith('gemini-3') else f"[{style}] {text}"
    body = json.dumps({"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}}}}).encode()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    for a in range(5):
        try:
            rq = urllib.request.Request(url, body, {"Content-Type": "application/json"})
            r = json.load(urllib.request.urlopen(rq, timeout=180))
            parts = r['candidates'][0].get('content', {}).get('parts', [])
            data = [p['inlineData']['data'] for p in parts if 'inlineData' in p]; mt = [p['inlineData'].get('mimeType','') for p in parts if 'inlineData' in p]
            if not data: raise RuntimeError('no audio: ' + json.dumps(r)[:200])
            pcm = base64.b64decode(data[0])
            if mt and 'wav' in mt[0]: open(out + '.in.wav', 'wb').write(pcm); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', out + '.in.wav', '-ar', '44100', '-ac', '1', out], check=True); return out
            open(out + '.pcm', 'wb').write(pcm)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', out + '.pcm', '-ar', '44100', out], check=True)
            return out
        except Exception as e:
            err = e; time.sleep(3 * (a + 1))
    raise err
if __name__ == '__main__':
    for m in ['gemini-2.5-pro-preview-tts', 'gemini-2.5-flash-preview-tts']:
        try: print(m, gtts('では、最後のかた、どうぞ', 'Charon', '落ち着いた司会者の声で、少し緊張気味に。', f'test_{m}.wav', m))
        except Exception as e: print(m, 'ERR', e)
