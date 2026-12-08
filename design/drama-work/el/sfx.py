import json,urllib.request,sys
J={'door':('Japanese school classroom wooden sliding door opened briskly, single rattle slide, dry indoor',1.5),
'slam':('a single heavy metallic robotic stomp on a classroom floor, deep thud with slight metal clank',1.2),
'heartbeat':('slow nervous human heartbeat, deep low thumps, close and intimate, no music',4.0),
'whoosh':('low eerie descending whoosh, subtle cinematic transition',1.8),
'drone':('faint ominous low ambient drone, foggy city atmosphere, no melody',6.0),
'shine':('soft magical sparkle shimmer, a gentle twinkle chime',1.5),
'pop':('small clean UI pop sound for a graph appearing on screen',0.6),
'ping':('smartphone message notification ping, short and clean',0.8)}
for k in sys.argv[1:]:
    p,d=J[k]
    rq=urllib.request.Request('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128',json.dumps({'text':p,'duration_seconds':d,'prompt_influence':0.5}).encode(),{'xi-api-key':'x','Content-Type':'application/json'})
    try: open(f'sfx/{k}.mp3','wb').write(urllib.request.urlopen(rq,timeout=120).read()); print(k,'ok')
    except urllib.error.HTTPError as e: print(k,e.code,e.read()[:200])
