import sys,json
from PIL import Image,ImageDraw,ImageFont,ImageFilter,ImageEnhance
R='/home/user/obolo_order/apps/web/public/ac/'
ST='/tmp/claude-0/wt-nep2/design/style-ac/neptune2/stage/'
F=ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf',22)
W,H=780,1688
NAMES={1:'みお',2:'そうた',3:'あや',4:'けんと',5:'まゆみ',6:'ひろし',7:'ふみえ',8:'るい'}
def tag(d,x,y,t):
    w=d.textlength(t,font=F)+34
    d.rounded_rectangle([x-w/2,y-17,x+w/2,y+17],17,fill=(14,16,34,215))
    d.ellipse([x-w/2+10,y-5,x-w/2+20,y+5],fill=(240,210,120))
    d.text((x-w/2+26,y-12),t,font=F,fill=(255,255,255))
def fx(im):
    a=im.split()[-1]; rgb=im.convert('RGB')
    rgb=ImageEnhance.Color(rgb).enhance(0.85); rgb=ImageEnhance.Brightness(rgb).enhance(0.95)
    out=rgb.convert('RGBA'); out.putalpha(a); return out
def put(base,im,cx,by,h,glow=None):
    s=h/im.height; im=im.resize((int(im.width*s),int(h)),Image.LANCZOS)
    x=int(cx-im.width/2); y=int(by-im.height)
    sh=Image.new('RGBA',base.size,(0,0,0,0)); d=ImageDraw.Draw(sh)
    d.ellipse([cx-im.width*0.35,by-im.height*0.05,cx+im.width*0.35,by+im.height*0.04],fill=(0,0,0,90))
    base.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8)))
    if glow:
        g=Image.new('RGBA',base.size,(0,0,0,0)); gi=Image.new('RGBA',im.size,glow); gi.putalpha(im.split()[-1].filter(ImageFilter.GaussianBlur(10)))
        g.paste(gi,(x,y),gi); base.alpha_composite(g.filter(ImageFilter.GaussianBlur(12)))
    base.alpha_composite(im,(x,y)); return x,y,im.width,im.height
def stage(name,fx_=0.5):
    s=Image.open(ST+name+'.jpg').convert('RGBA'); sc=H/s.height; s=s.resize((int(s.width*sc),H),Image.LANCZOS)
    x=int((s.width-W)*fx_); return s.crop((x,0,x+W,H)),x,sc
def portrait(base,cx,cy,r):
    p=Image.open(R+'personas/p5-stand.webp').convert('RGBA')
    p=p.crop((0,0,p.width,int(p.height*0.55)))
    s=(r*1.9)/p.width; p=p.resize((int(p.width*s),int(p.height*s)),Image.LANCZOS)
    g=Image.linear_gradient('L').resize(p.size); g=g.point(lambda v:255 if v<150 else int(255*(255-v)/105)); a=Image.composite(p.split()[-1],Image.new('L',p.size,0),g); p.putalpha(a)
    m=Image.new('L',base.size,0); ImageDraw.Draw(m).ellipse([cx-r*0.93,cy-r*0.93,cx+r*0.93,cy+r*0.93],fill=255)
    layer=Image.new('RGBA',base.size,(0,0,0,0)); layer.alpha_composite(p,(int(cx-p.width/2),int(cy-r*0.85)))
    a=Image.composite(layer.split()[-1],Image.new('L',base.size,0),m).point(lambda v:int(v*0.9)); layer.putalpha(a)
    base.alpha_composite(layer)
def mock(name,cfg,out):
    base,ox,sc=stage(name,cfg.get('fx',0.5)); d=ImageDraw.Draw(base)
    bx,by,br=cfg['bubble']; portrait(base,bx*1024*sc-ox,by*1536*sc,br*1024*sc)
    tag(d,bx*1024*sc-ox,by*1536*sc-br*1024*sc+30,NAMES[5])
    for k,(cx,b,h) in cfg['obj'].items():
        o=Image.open(R+f'objects/neptune-{k}.webp').convert('RGBA'); put(base,o,cx,b,h,glow=(120,200,255,120))
    for n,cx,b,h in cfg['figs']:
        f=fx(Image.open(R+f'sample/neptune/p{n}.webp').convert('RGBA')); x,y,w,hh=put(base,f,cx,b,h,glow=(170,220,255,90)); tag(d,cx,b-4,NAMES[n])
    base.convert('RGB').save(out,quality=88)
figs=[(6,130,1680,330),(7,650,1680,320),(2,150,1330,230),(8,470,1290,220),(3,120,860,180),(1,560,760,170)]
CFG={
 'split-a':{'fx':0.5,'bubble':(0.655,0.183,0.215),'obj':{'ride':(630,1080,170),'seat':(600,1470,240)},'figs':figs},
 'split-d':{'fx':0.4,'bubble':(0.31,0.14,0.16),'obj':{'ride':(630,1080,170),'seat':(600,1470,240)},'figs':figs},
 'under-a':{'fx':0.5,'bubble':(0.44,0.14,0.13),'obj':{'ride':(150,1150,160),'seat':(610,1460,240)},'figs':figs},
 'under-b':{'fx':0.55,'bubble':(0.525,0.125,0.16),'obj':{'ride':(150,1150,160),'seat':(610,1460,240)},'figs':figs},
}
import os
O=sys.argv[1]
for k,c in CFG.items(): mock(k,c,f'{O}/m-{k}.jpg')
