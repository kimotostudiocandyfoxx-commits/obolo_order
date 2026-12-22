"""free recolour mock-ups: apply planet-patterns.json (dark / mid / light tone-band colours, optional accent band) to the cleaned mattes.
usage: python3 planet-pattern-mock.py <planet-discs dir> <patterns.json> <out dir>"""
import sys,json,importlib.util,numpy as np
from PIL import Image
here=__file__.rsplit('/',1)[0]
spec=importlib.util.spec_from_file_location('pcl',here+'/planet-color-lib.py');P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
D,pj,out=sys.argv[1:4];pats=json.load(open(pj))
sig=lambda x:1/(1+np.exp(-x))
def gblur(a,sg):
    r=int(sg*3);k=np.exp(-np.arange(-r,r+1)**2/(2*sg*sg));k/=k.sum()
    a=np.pad(a,r,mode='edge');a=np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),0,a);return np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),1,a)
okh=lambda h:P.rgb2oklab(P.hex2rgb(h))
for pl,cfg in pats.items():
    im=Image.open(f"{D}/{cfg['src']}").convert('RGBA')
    if im.width>512: im=im.resize((512,512),Image.LANCZOS)
    a=np.asarray(im).astype(float)/255;H=a.shape[0];al=a[...,3];lab=P.rgb2oklab(a[...,:3]);L=lab[...,0]
    Ls=gblur(L,H*0.008);bm=(al>0.5).astype(float)
    shade=gblur(Ls*bm,H*0.09)/np.maximum(gblur(bm,H*0.09),1e-3);Lh=Ls-shade
    body=bm>0;v=Lh[body];q30,q75=np.quantile(v,[0.30,0.75]);sc=max(0.004,(np.quantile(v,.75)-np.quantile(v,.25))*0.12)
    prot=1-np.clip((L-0.45)/0.14,0,1)
    yy=np.linspace(0,1,H)[:,None]*np.ones((1,H))
    for pn in ('P1','P2','P3'):
        c=cfg[pn];wd=sig((q30-Lh)/sc);wl=sig((Lh-q75)/sc);wm=np.clip(1-wd-wl,0,1);cls=[wd,wm,wl]
        mean=[(lab*(w*body)[...,None]).sum((0,1))/((w*body).sum()+1e-9) for w in cls]
        T=[okh(c['dark']),okh(c['mid']),okh(c['light'])];new=np.zeros_like(lab)
        for k,(w,Tk,Mk) in enumerate(zip(cls,T,mean)):
            t=np.broadcast_to(Tk,lab.shape).copy()
            if c.get('accent') and k<2:
                ac=np.exp(-((yy-c['ay'])/0.06)**2)[...,None];t=t*(1-ac)+okh(c['accent'])*ac
            new+=w[...,None]*(t+np.stack([(L-Mk[0])*0.9,(lab[...,1]-Mk[1])*0.4,(lab[...,2]-Mk[2])*0.4],-1))
        new=new*(1-prot[...,None])+lab*prot[...,None]
        o=np.clip(P.oklab2rgb(new),0,1)
        Image.fromarray((np.dstack([o,al])*255).round().astype(np.uint8),'RGBA').save(f'{out}/{pl}-{pn}.png')
    Image.fromarray((a*255).round().astype(np.uint8),'RGBA').save(f'{out}/{pl}-now.png')
print('ok')
