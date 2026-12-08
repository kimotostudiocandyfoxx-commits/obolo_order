import sys,subprocess as sp,numpy as np,wave
S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
sys.path.insert(0,S+'/se'); import post as P
from PIL import Image,ImageDraw,ImageFont
F='/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
cur={'door':P.file('door'),'slam':P.lp(P.file('slam'),1800),'heartbeat':P.heartbeat(4.0,100,62,0.42),'whoosh':P.whoosh(1.8,0.2),'drone':P.drone(6.0,46,0.10),'shine':P.file('shine'),'pop':P.pop(988,0.14),'ping':P.file('ping')}
JP={'door':'教室のドア（ガラッ）／MIKIE編 冒頭','slam':'ドリル足の着地（ズン）／MIKIE編 転校生登場','heartbeat':'心臓の鼓動／MIKIE編 3人のシーン','whoosh':'メガネをかける瞬間のヒュー','drone':'霧の街の不穏な低音','shine':'招待状のキラッ','pop':'グラフ・順位表が出るポン／MISAKO編','ping':'スマホ通知音／MISAKO編'}
def wav(x,p):
    x=np.asarray(x,np.float32); x=x/ (np.abs(x).max()+1e-9)*0.6
    w=wave.open(p,'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(P.SR); w.writeframes((x*32767).astype(np.int16).tobytes()); w.close()
def card(path,n,k,lab,col):
    im=Image.new('RGB',(1280,720),(18,18,24)); d=ImageDraw.Draw(im)
    d.text((60,60),f'効果音 {n}',font=ImageFont.truetype(F,40),fill=(170,170,170))
    d.text((60,140),JP[k],font=ImageFont.truetype(F,48),fill=(235,235,235))
    d.text((60,500),lab,font=ImageFont.truetype(F,64),fill=col); im.save(path)
segs=[]
for n,k in enumerate(cur,1):
    wav(cur[k],f'sfx/{k}_cur.wav')
    e=P.load(f'sfx/{k}.mp3'); wav(e,f'sfx/{k}_el.wav')
    for tag,lab,col in [('cur','① 現行（合成・既存素材）',(120,200,255)),('el','② ElevenLabs 効果音生成',(255,170,90))]:
        card(f'sfx/{k}_{tag}.png',n,k,lab,col)
        sp.run(['ffmpeg','-y','-loglevel','error','-loop','1','-i',f'sfx/{k}_{tag}.png','-i',f'sfx/{k}_{tag}.wav','-filter_complex','[1]adelay=500,apad=pad_dur=1.0,aformat=sample_rates=48000:channel_layouts=stereo[a]','-map','0:v','-map','[a]','-shortest','-r','30','-c:v','libx264','-pix_fmt','yuv420p','-tune','stillimage','-c:a','aac','-b:a','192k',f'sfx/{k}_{tag}.mp4'],check=True)
        segs.append(f'{k}_{tag}.mp4')
open('sfx/list.txt','w').write(''.join(f"file '{s}'\n" for s in segs))
sp.run(['ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i','sfx/list.txt','-c','copy',S+'/ElevenLabs比較_効果音.mp4'],check=True)
