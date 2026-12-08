import os,json,base64,urllib.request,sys,concurrent.futures as cf,subprocess,time
S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/bgm/'
CUES={
'roof':('lyria-3.5',"Instrumental underscore for a Japanese anime drama rooftop scene at dusk. Solo felt piano, soft sustained strings enter gently after 15 seconds, slow 66 bpm, D major, tender, bittersweet and quietly hopeful, minimal and sparse, no drums, no vocals, no choir, ends with a soft fade. About 60 seconds."),
'cafe':('lyria-3-clip-preview',"Instrumental underscore for a warm anime drama cafe scene. Gentle nylon acoustic guitar and soft celesta with light piano, 80 bpm, nostalgic and warm, intimate, no drums, no vocals, calm ending. 30 seconds."),
'gate':('lyria-3.5',"Instrumental cinematic anime underscore for a mysterious, moving finale: a glowing envelope, an old gatekeeper, a magical gate opening. Low warm strings and soft harp arpeggios, a music box motif, slow 60 bpm, building gently to a luminous, hopeful swell with soft choir pads (no words), then resolving softly. No drums, no vocals. About 45 seconds."),
'stage':('lyria-3-clip-preview',"Bright upbeat J-pop idol audition stage backing track, 128 bpm, synth, electric guitar, drums and bass, energetic and sparkling, instrumental only, no vocals. 30 seconds."),
}
def gen(name,n):
    m,p=CUES[name]; m=os.environ.get('LM',m); p=p+os.environ.get('ADD','')
    body=json.dumps({"contents":[{"parts":[{"text":p}]}]}).encode()
    url=f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent"
    for a in range(3):
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(url,body,{"Content-Type":"application/json"}),timeout=300))
            for pt in d['candidates'][0]['content']['parts']:
                if 'inlineData' in pt:
                    o=f'{S}{name}_{os.environ.get("TAG","")}{n}.mp3'; open(o,'wb').write(base64.b64decode(pt['inlineData']['data'])); return o
        except Exception as e: print(name,n,e); time.sleep(5)
jobs=[(c,i) for c in sys.argv[1].split(',') for i in range(int(sys.argv[2]))]
with cf.ThreadPoolExecutor(6) as ex:
    for o in ex.map(lambda j: gen(*j), jobs): print(o, o and subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',o],capture_output=True,text=True).stdout.strip())
