"""Jupiter recolour variants: map the disc's tone bands (dark / mid / light, by smoothed OKLab L) to new band colours, keep the painted texture, outline, icon and orbit.
usage: python3 jupiter-recolour.py <matted jupiter png (RGBA)> <out dir>"""
import sys,json,importlib.util,numpy as np
from PIL import Image,ImageFilter
here=__file__.rsplit('/',1)[0]
spec=importlib.util.spec_from_file_location('pcl',here+'/planet-color-lib.py');P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
src,out=sys.argv[1],sys.argv[2]
im=np.asarray(Image.open(src).convert('RGBA')).astype(float)/255
H,W=im.shape[:2];rgb=im[...,:3];al=im[...,3]
lab=P.rgb2oklab(rgb);L=lab[...,0]
def gblur(a,sg):
    r=int(sg*3);k=np.exp(-np.arange(-r,r+1)**2/(2*sg*sg));k/=k.sum()
    a=np.pad(a,r,mode='edge');a=np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),0,a);return np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),1,a)
Ls=gblur(L,H*0.008)
sig=lambda x:1/(1+np.exp(-x))
bm=(al>0.5).astype(float)
shade=gblur(Ls*bm,H*0.09)/np.maximum(gblur(bm,H*0.09),1e-3)     # the large-scale lighting of the globe; the bands are what is left
Lh=Ls-shade
prot=1-np.clip((L-0.52)/0.14,0,1)         # dark brown outline stays as painted
body=(al>0.5)
yy=np.linspace(0,1,H)[:,None]*np.ones((1,W))
def okhex(h):return P.rgb2oklab(P.hex2rgb(h))
VAR={ # name: (dark, mid, light, accent hex or None, accent centre y, label)
 'J1':('#C99A72','#9CCB82','#E6F0C8',None,0,'sage green, warm caramel bands'),
 'J2':('#B98B69','#A3CC88','#F6E8CC',None,0,'mostly sage, cocoa stripes, cream band'),
 'J3':('#BE936E','#DDBB93','#F5E6CD','#A9D18E',0.50,'brown dominant, one green accent band'),
 'J4':('#CE9B4F','#E3BC7C','#CDEBD8',None,0,'golden-ochre brown, mint highlights'),
}
res={}
DTH={'J1':-0.012,'J2':-0.030,'J3':-0.012,'J4':-0.012}
for k,(d,m,l,acc,ay,lbl) in VAR.items():
    wd=sig((DTH[k]-Lh)/0.010);wl=sig((Lh-0.022)/0.010);wm=np.clip(1-wd-wl,0,1);cls=[wd,wm,wl]
    mean=[(lab*(w*body)[...,None]).sum((0,1))/((w*body).sum()+1e-9) for w in cls]
    T=[okhex(d),okhex(m),okhex(l)]
    if acc: # the accent band: dark and mid pixels near the middle turn sage green
        a=np.exp(-((yy-ay)/0.055)**2)[...,None];accT=okhex(acc)
    new=np.zeros_like(lab)
    for w,Tk,Mk in zip(cls,T,mean):
        t=np.broadcast_to(Tk,lab.shape).copy()
        if acc and Tk is not T[2]: t=t*(1-a)+accT*a
        new+=w[...,None]*(t+np.stack([(lab[...,0]-Mk[0])*1.0,(lab[...,1]-Mk[1])*0.45,(lab[...,2]-Mk[2])*0.45],-1))
    new=new*(1-prot[...,None])+lab*prot[...,None]
    o=np.clip(P.oklab2rgb(new),0,1);res_im=np.dstack([o,al])
    Image.fromarray((res_im*255).round().astype(np.uint8),'RGBA').save(f'{out}/{k}.png')
    mm=(al>0.98)&((np.hypot(*(np.mgrid[0:H,0:W]-H/2))<0.3*H))
    res[k]={'label':lbl,'bands':[d,m,l]+([acc] if acc else []),'dominant':P.rgb2hex(np.median(o[mm],0))}
base=np.median(rgb[(al>0.98)&(np.hypot(*(np.mgrid[0:H,0:W]-H/2))<0.3*H)],0)
res['current']={'label':'current green','bands':[],'dominant':P.rgb2hex(base)}
json.dump(res,open(out+'/variants.json','w'),indent=1,ensure_ascii=False);print(json.dumps(res,indent=1))
