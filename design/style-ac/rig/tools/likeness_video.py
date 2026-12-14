import cv2, subprocess, os, json, numpy as np
from PIL import Image, ImageDraw, ImageFont
F='/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
def start(p):
    c=cv2.VideoCapture(p); fps=c.get(cv2.CAP_PROP_FPS) or 25; i=0
    while True:
        ok,f=c.read()
        if not ok: return 0
        if (f[...,2].astype(int)-f[...,0]>60).mean()>0.03: return i/fps+0.3
        i+=1
def trim(n,out,w=180,h=320,dur=7.6):
    s=start(f'vid/{n}.webm')
    subprocess.run(['ffmpeg','-y','-loglevel','error','-ss',f'{s:.2f}','-i',f'vid/{n}.webm','-t',str(dur),'-vf',f'crop=300:600:30:20,scale={w}:{h},fps=24','-an','-c:v','libx264','-crf','24','-pix_fmt','yuv420p',out])
def label(path,text,w,h=30):
    im=Image.new('RGB',(w,h),(24,20,44)); d=ImageDraw.Draw(im); d.text((6,5),text,font=ImageFont.truetype(F,15),fill=(243,234,216)); im.save(path)
def grid(rows,cols,names,title,out,toprow,leftcol):
    os.makedirs('tmp',exist_ok=True)
    for n in names: trim(n,f'tmp/{n}.mp4')
    # labels as images
    label('tmp/title.png',title,180*cols+110)
    for j,t in enumerate(toprow): label(f'tmp/c{j}.png',t,180)
    for i,t in enumerate(leftcol):
        im=Image.new('RGB',(110,320),(24,20,44)); d=ImageDraw.Draw(im); d.text((6,150),t,font=ImageFont.truetype(F,15),fill=(230,200,150)); im.save(f'tmp/r{i}.png')
    inputs=[];filt=[];k=0
    def add(a,img=False):
        nonlocal k
        inputs.extend((['-loop','1','-t','7.6'] if img else [])+['-i',a]); k+=1; return k-1
    t=add('tmp/title.png',True)
    cs=[add(f'tmp/c{j}.png',True) for j in range(cols)]
    rs=[add(f'tmp/r{i}.png',True) for i in range(rows)]
    vs=[[add(f'tmp/{names[i*cols+j]}.mp4') for j in range(cols)] for i in range(rows)]
    blank=add('tmp/r0.png',True)
    parts=[]
    filt.append(f"[{blank}:v]crop=110:30:0:0,setsar=1[bl]")
    filt.append(''.join(f'[{c}:v]setsar=1[c{j}];' for j,c in enumerate(cs)).rstrip(';'))
    filt.append(f"[bl]{''.join(f'[c{j}]' for j in range(cols))}hstack={cols+1}[hdr]")
    for i in range(rows):
        filt.append(f"[{rs[i]}:v]setsar=1[rr{i}];"+''.join(f'[{v}:v]setsar=1[v{i}{j}];' for j,v in enumerate(vs[i])).rstrip(';'))
        filt.append(f"[rr{i}]{''.join(f'[v{i}{j}]' for j in range(cols))}hstack={cols+1}[row{i}]")
    filt.append(f"[{t}:v]setsar=1[tt];[tt][hdr]{''.join(f'[row{i}]' for i in range(rows))}vstack={rows+2},fps=24[o]")
    subprocess.run(['ffmpeg','-y','-loglevel','error',*inputs,'-filter_complex',';'.join(filt),'-map','[o]','-t','7.6','-c:v','libx264','-crf','26','-pix_fmt','yuv420p','-movflags','+faststart',out],check=True)
S=['① そっくり','② 似顔絵','③ しっかり','④ キャラ化']
grid(3,4,[f'p1-s{s}-{b}' for b in ['A48','A43','C'] for s in [1,2,3,4]],'見本1：似せ方 × 頭身（立つ→話す→首をかしげる→手をふる）','likeness-p1.mp4',S,['約4.8頭身','約4.3頭身','C 約6.7'])
grid(2,4,[f'p8-s{s}-{b}' for b in ['A48','C'] for s in [1,2,3,4]],'見本3（メガネ）：似せ方 × 頭身','likeness-p8.mp4',S,['約4.8頭身','C 約6.7'])
grid(1,4,['mk-fox','mk-rabbit','mk-cat','mk-moon'],'目印：耳はときどきピクッと動く','likeness-marks.mp4',['きつね耳','うさぎ耳','ねこ耳','月の紋章'],['目印'])

def trimface(n,out):
    s=start(f'vid/{n}.webm')
    subprocess.run(['ffmpeg','-y','-loglevel','error','-ss',f'{s:.2f}','-i',f'vid/{n}.webm','-t','7.6','-vf','crop=130:130:115:85,scale=200:200:flags=lanczos,fps=24','-an','-c:v','libx264','-crf','22','-pix_fmt','yuv420p',out])
