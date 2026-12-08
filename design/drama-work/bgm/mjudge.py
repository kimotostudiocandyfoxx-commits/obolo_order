import json,base64,urllib.request,sys,glob,concurrent.futures as cf
D={'roof':'屋上、主人公ソウタがヒロインに未来の話をされ、目を見せ、去っていく、切なく前向きな約60秒の場面の劇伴。セリフの下に流すので主張しすぎないこと',
   'cafe':'カフェで幼なじみの女の子が夢を語りノートを開く、温かい約30秒の場面の劇伴。セリフの下',
   'gate':'光る封筒、謎の門番、門が開く感動的なフィナーレ約40秒の劇伴',
   'stage':'アイドルオーディション会場で他の参加者がパフォーマンスしている音（壁越しにこもらせて使う）'}
def j(f):
    cue=f.split('/')[-1].split('_')[0]
    body=json.dumps({"contents":[{"parts":[{"text":f"あなたはアニメの音響監督。この曲は「{D[cue]}」用の候補。安っぽさ、AI生成っぽい破綻、音質、場面への合い方を厳しく評価し、JSONのみ: {{\"score\":1-10,\"issues\":\"...\",\"best_section\":\"使うなら何秒から何秒\"}}"},{"inlineData":{"mimeType":"audio/mp3","data":base64.b64encode(open(f,'rb').read()).decode()}}]}],"generationConfig":{"responseMimeType":"application/json"}}).encode()
    r=json.load(urllib.request.urlopen(urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/models/gemini-pro-latest:generateContent",body,{"Content-Type":"application/json"}),timeout=300))
    return f,json.loads(r['candidates'][0]['content']['parts'][0]['text'])
with cf.ThreadPoolExecutor(6) as ex:
    for f,r in ex.map(j,sorted(glob.glob(sys.argv[1]))): print(f.split('/')[-1],r)
