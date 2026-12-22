import os
import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from ok import *
from PIL import Image, ImageDraw
def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
HEX={'sakura':'#F5889E','coral':'#F5AC6A','tamago':'#FBD76A','wakaba':'#BBCD82','mint':'#5CC9C6','sky':'#A9D9F2','fuji':'#D1B5F7','ruri':'#6591F2'}
def hex2lch(h):
    c=np.array([[[int(h[i:i+2],16) for i in (1,3,5)]]],dtype=float); L,C,H=lch(c); return float(L[0,0]),float(C[0,0]),float(H[0,0])
def robe_mask(rgba):
    rgb=rgba[...,:3]; a=rgba[...,3]/255.0
    L,C,H=lch(rgb); h,w=L.shape
    d=((H-30+180)%360)-180
    hue=1-ss(16,30,np.abs(d))            # red-brown 8..52 deg
    chroma=ss(0.06,0.09,C)
    yy=(np.arange(h)/h)[:,None]*np.ones((1,w))
    body=ss(0.33,0.40,yy)               # below the chin: hair / face / hood-less head stay
    return hue*chroma*body*a
def oklab_to_rgb(lab):
    L,a,b=lab[...,0],lab[...,1],lab[...,2]
    l=(L+0.3963377774*a+0.2158037573*b)**3; m=(L-0.1055613458*a-0.0638541728*b)**3; s=(L-0.0894841775*a-1.2914855480*b)**3
    r=4.0767416621*l-3.3077115913*m+0.2309699292*s; g=-1.2684380046*l+2.6097574011*m-0.3413193965*s; bl=-0.0041960863*l-0.7034186147*m+1.7076147010*s
    c=np.clip(np.stack([r,g,bl],-1),0,1); return np.where(c<=0.0031308,c*12.92,1.055*c**(1/2.4)-0.055)*255
def tint(rgba,m,id,k,lift=0.55,band=(0.05,0.095,0.70,0.86)):
    rgb=rgba[...,:3]; lab=oklab(rgb); L,C,H=lch(rgb)
    Lt,Ct,Ht=hex2lch(HEX[id]); Ct=min(band[1],max(band[0],Ct*0.8)); Lt=min(band[3],max(band[2],Lt))
    Cn=Ct*np.clip(C/0.125,0.35,1.25)
    Ln=L+(Lt-L)*lift*0.0+ (Lt-0.50)*lift          # lift the dark robe toward the pastel band, keep its own shading
    tgt=np.stack([Ln,Cn*np.cos(np.radians(Ht)),Cn*np.sin(np.radians(Ht))],-1)
    out=lab+(tgt-lab)*(m*k)[...,None]
    o=rgba.copy(); o[...,:3]=oklab_to_rgb(out); return o
if __name__=='__main__':
    figs=sys.argv[1].split(','); BG=(236,230,244)
    cw,ch=192,288; cols=['orig']+list(HEX); rows=[]
    sheet=Image.new('RGB',(cw*9,ch*len(figs)*2),BG); dr=ImageDraw.Draw(sheet)
    for fi,f in enumerate(figs):
        im=Image.open(f'{f}.webp').convert('RGBA'); a=np.array(im).astype(float)
        m=robe_mask(a)
        if fi==0: Image.fromarray((m*255).astype(np.uint8)).save('robemask.png')
        for ri,(k,name) in enumerate([(0.5,'soft'),(0.85,'strong')]):
            for ci,c in enumerate(cols):
                o=a if c=='orig' else tint(a,m,c,k)
                t=Image.fromarray(np.clip(o,0,255).astype(np.uint8),'RGBA').resize((cw,ch),Image.LANCZOS)
                sheet.paste(t,(ci*cw,(fi*2+ri)*ch),t)
            dr.text((4,(fi*2+ri)*ch+4),f'{f} {name}',fill=(60,40,60))
    sheet.save('robe_sheet.png'); print('ok')
