import json,subprocess as sp
from PIL import Image,ImageDraw,ImageFont
F='/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
NM={'A':'審査員A（左）','C':'司会・審査員C（中央）','M':'MISAKO','R':'リナ','S':'ソウタ','Y':'ユイ'}
EV={'A':'Bill（英語標準ボイス）','C':'George（英語標準ボイス）','M':'Lily（英語標準ボイス）','R':'Sarah（英語標準ボイス）','S':'Will（英語標準ボイス）','Y':'Jessica（英語標準ボイス）'}
def card(path,n,sp_,text,which,col):
    im=Image.new('RGB',(1280,720),(18,18,24)); d=ImageDraw.Draw(im)
    d.text((60,50),f'{n}. {NM[sp_]}',font=ImageFont.truetype(F,44),fill=(230,230,230))
    f=ImageFont.truetype(F,34); y=150; line=''
    for ch in text:
        if d.textlength(line+ch,font=f)>1160: d.text((60,y),line,font=f,fill=(200,200,200)); y+=50; line=''
        line+=ch
    d.text((60,y),line,font=f,fill=(200,200,200))
    d.text((60,520),which,font=ImageFont.truetype(F,64),fill=col)
    im.save(path)
segs=[]
def aud(src,out):
    sp.run(['ffmpeg','-y','-loglevel','error','-i',src,'-af','silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-18:TP=-1.5,apad=pad_dur=1.0','-ar','48000','-ac','2',out],check=True)
def seg(img,a,out):
    sp.run(['ffmpeg','-y','-loglevel','error','-loop','1','-i',img,'-f','lavfi','-t','0.6','-i','anullsrc=r=48000:cl=stereo','-i',a,'-filter_complex','[1][2]concat=n=2:v=0:a=1[a]','-map','0:v','-map','[a]','-shortest','-r','30','-c:v','libx264','-pix_fmt','yuv420p','-tune','stillimage','-c:a','aac','-b:a','192k',out],check=True)
for r in json.load(open('res.json')):
    i=r['i']; n=i+1
    g=f"../{'mk9' if r['part']=='p2' else 'mk10'}/vo/{r['k']}.wav"
    for tag,src,lab,col in [('g',g,'① Gemini（現行）',(120,200,255)),('e',r['best'][1],'② ElevenLabs v4 / '+EV[r['sp']],(255,170,90))]:
        card(f'cmp/{i}{tag}.png',n,r['sp'],r['text'],lab,col); aud(src,f'cmp/{i}{tag}.wav'); seg(f'cmp/{i}{tag}.png',f'cmp/{i}{tag}.wav',f'cmp/{i}{tag}.mp4'); segs.append(f'cmp/{i}{tag}.mp4')
open('cmp/list.txt','w').write(''.join(f"file '{s.split('/')[1]}'\n" for s in segs))
sp.run(['ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i','cmp/list.txt','-c','copy','../ElevenLabs比較_v4.mp4'],check=True)
