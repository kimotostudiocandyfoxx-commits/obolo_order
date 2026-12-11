"""Mock: ordinary users as minis (production figure pipeline) on the AC homes. A minis / B full-size (app screenshot) / C mix."""
import sys, os, json, numpy as np
sys.path.insert(0,'/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/style-ac/work')
from comp import place, trim, clean_alpha, font, labels, NAMES, COL, M
from PIL import Image, ImageDraw, ImageFilter
W,H=780,1688
PUB='/home/user/obolo_order/apps/web/public/'
FIG='/tmp/claude-0/wt-miniusers/design/style-ac/mini-users/figs/'
PAL='/home/user/obolo_order/design/style-ac/palm/stand/'
SHOT='/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/achome2/'
PP={'p1':'p1-teen-girl','p2':'p2-teen-boy','p3':'p3-woman-20s','p4':'p4-man-20s','p5':'p5-woman-40s','p6':'p6-man-50s','p7':'p7-woman-70s','p8':'p8-nb-20s'}
FOCUS={'moon':0.0,'saturn':1.0,'jupiter':0.5,'mercury':0.6,'uranus':0.1}
RIM={'moon':(200,215,255),'saturn':(255,215,235),'jupiter':(255,214,150),'mercury':(255,245,215),'uranus':(255,236,210)}
KIND={'moon':'saturnChibi','saturn':'saturnChibi','jupiter':'jupiter','mercury':'mercury','uranus':'uranus'}
def stage(n):
    bg=Image.open(PUB+f'ac/stage/{n}.webp').convert('RGB'); s=H/bg.height
    bg=bg.resize((round(bg.width*s),H),Image.LANCZOS); x=round((bg.width-W)*FOCUS[n])
    return bg.crop((x,0,x+W,H)).convert('RGBA')
def obj(n,k): return Image.open(PUB+f'ac/objects/{n}-{k}.webp').convert('RGBA')
def glow(bg,cx,cy,r,col,k=120):
    g=Image.new('RGBA',bg.size,(0,0,0,0)); ImageDraw.Draw(g).ellipse((cx-r,cy-r,cx+r,cy+r),fill=col+(k,))
    bg.alpha_composite(g.filter(ImageFilter.GaussianBlur(max(1,r/2.2))))
def put_obj(bg,n,k,cx,cy,h,rim):
    im=trim(obj(n,k)); s=h/im.height; im=im.resize((round(im.width*s),round(h)),Image.LANCZOS)
    glow(bg,cx,cy,h*0.62,rim,90)
    # rune ring under it
    d=ImageDraw.Draw(bg); rw=im.width*0.42
    d.ellipse((cx-rw,cy+h*0.5-rw*0.16,cx+rw,cy+h*0.5+rw*0.16),outline=rim+(170,),width=2)
    bg.alpha_composite(im,(round(cx-im.width/2),round(cy-h/2)))
    return bg
def mini(p,n): return Image.open(FIG+f'{PP[p]}__{KIND[n]}.png')
def raw(bg,im,cx,feet,h,flip=False):
    im=clean_alpha(trim(im.convert('RGBA')))
    if flip: im=im.transpose(Image.FLIP_LEFT_RIGHT)
    s=h/im.height; im=im.resize((max(1,round(im.width*s)),round(h)),Image.LANCZOS)
    bg.alpha_composite(im,(round(cx-im.width/2),round(feet-h))) if cx-im.width/2>=0 and feet-h>=0 else bg.paste(im,(round(cx-im.width/2),round(feet-h)),im)
    return bg
def painterly(im,k=1.0):
    """cheap code-only integration: soften lines a touch, lower saturation/contrast toward painting, keep alpha"""
    a=np.asarray(im.convert('RGBA')).astype(np.float32); rgb=a[...,:3]
    g=rgb.mean(-1,keepdims=True); rgb=g+(rgb-g)*(1-0.25*k)            # less saturated
    rgb=128+(rgb-128)*(1-0.12*k)                                       # less contrast
    out=Image.fromarray(np.dstack([rgb,a[...,3]]).clip(0,255).astype(np.uint8),'RGBA')
    sm=out.filter(ImageFilter.ModeFilter(5)).filter(ImageFilter.SMOOTH_MORE) if k>0 else out
    return Image.blend(out,sm,0.6*k)
def mput(bg,p,n,cx,feet,h,integrate,flip=False,haze=0.0,shadow=True):
    im=mini(p,n)
    if not integrate: return raw(bg,im,cx,feet,h,flip),None
    return place(bg,painterly(im),cx,feet,h,haze=haze,rim=RIM[n],rim_k=0.55,shadow=shadow,flip=flip)
def chrome(bg):
    d=ImageDraw.Draw(bg); x,y,r=W-62,92,32
    d.ellipse((x-r,y-r,x+r,y+r),fill=(12,16,36,170),outline=(255,255,255,60),width=2)
    f=font(34); d.text((x-9,y-20),'?',font=f,fill=(240,240,248)); return bg
