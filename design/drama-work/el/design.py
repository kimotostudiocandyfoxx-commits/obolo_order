import json,urllib.request,base64,sys
def post(path,body):
    rq=urllib.request.Request('https://api.elevenlabs.io'+path,json.dumps(body).encode(),{'xi-api-key':'x','Content-Type':'application/json'})
    try: return json.load(urllib.request.urlopen(rq,timeout=240))
    except urllib.error.HTTPError as e: print(path,e.code,e.read()[:300]); sys.exit(1)
name,desc,text=sys.argv[1],sys.argv[2],sys.argv[3]
d=post('/v1/text-to-voice/design',{'voice_description':desc,'model_id':'eleven_ttv_v3','text':text})
for i,p in enumerate(d['previews']):
    open(f'prev_{name}_{i}.mp3','wb').write(base64.b64decode(p['audio_base_64']))
json.dump([p['generated_voice_id'] for p in d['previews']],open(f'prev_{name}.json','w'))
print(name,len(d['previews']))
