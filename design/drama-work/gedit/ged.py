import json,base64,urllib.request,sys,time,io
from PIL import Image
def ged(imgs, prompt, out, model='gemini-3-pro-image'):
    parts=[{"text":prompt}]
    for p in imgs:
        im=Image.open(p).convert('RGB'); b=io.BytesIO(); im.save(b,'JPEG',quality=92)
        parts.append({"inlineData":{"mimeType":"image/jpeg","data":base64.b64encode(b.getvalue()).decode()}})
    body=json.dumps({"contents":[{"parts":parts}],"generationConfig":{"responseModalities":["IMAGE"],"imageConfig":{"aspectRatio":"16:9"}}}).encode()
    url=f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    for a in range(3):
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(url,body,{"Content-Type":"application/json"}),timeout=300))
            for pt in d['candidates'][0]['content']['parts']:
                if 'inlineData' in pt:
                    Image.open(io.BytesIO(base64.b64decode(pt['inlineData']['data']))).convert('RGB').save(out,quality=93); return out
            print('noimg',json.dumps(d)[:300])
        except Exception as e: print('err',str(e)[:200]); time.sleep(5)
if __name__=='__main__':
    import concurrent.futures as cf
    jobs=[json.loads(l) for l in open(sys.argv[1]) if l.strip()]
    def one(j): return ged(j['imgs'],j['prompt'],j['out'],j.get('model','gemini-3-pro-image'))
    with cf.ThreadPoolExecutor(6) as ex:
        for o in ex.map(one,jobs): print(o)
