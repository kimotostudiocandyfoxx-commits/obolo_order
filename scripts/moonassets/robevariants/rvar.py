import os
import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np, os
from rv import *
from robe import oklab_to_rgb, HEX, hex2lch
from PIL import Image, ImageDraw
def lab_of(L,C,h): return np.array([L,C*np.cos(np.radians(h)),C*np.sin(np.radians(h))])
WHITE=np.array([0.975,0.0,0.01]); CREAM=np.array([0.95,0.004,0.02])
def yg(h): return 70<=h<=170       # yellow / green: lift
def palette(cid):
    Lm,Cm,hm=hex2lch(HEX[cid]); lift=0.07 if yg(hm) else 0.0
    soft=lab_of(min(0.9,max(0.78,Lm+0.02)),min(0.12,max(0.05,Cm*0.9)),hm)     # light member colour (for mixing with white)
    strong=lab_of(min(0.86,max(0.62 if not yg(hm) else 0.78,Lm-0.05+lift)),min(0.17,Cm*1.05),hm)
    deep=lab_of(min(0.78,max(0.50 if not yg(hm) else 0.70,Lm-0.17+lift)),min(0.16,Cm*1.0),hm)
    return dict(soft=soft,strong=strong,deep=deep,hue=hm)
def mixl(a,b,t): return a+(b-a)*t
def apply(a,m,cid,var):
    rgb=a[...,:3]; lab=oklab(rgb); L,C=lab[...,0],np.hypot(lab[...,1],lab[...,2])
    P=palette(cid); out=lab.copy(); h,w=L.shape
    def blend(target,wt): 
        nonlocal out; out=out*(1-wt[...,None])+target*wt[...,None]
    coatw=m['coat']; Lcm=0.47; Ccm=0.14
    def coat(t,tmap=None):
        tt=t if tmap is None else tmap
        base=mixl(CREAM,P['soft'],1.0)  # member light
        T=CREAM[None,None,:]+(P['soft']-CREAM)[None,None,:]*np.asarray(tt)[...,None] if np.ndim(tt)==2 else (CREAM+(P['soft']-CREAM)*tt)[None,None,:]*np.ones((h,w,1))
        dL=L-Lcm; k=0.55+0.45*np.clip((-dL-0.06)/0.14,0,1)
        # whitish coat lifted: keep shading, lighter so folds stay visible
        Lf=T[...,0]+dL*k*0.9; sc=np.clip(C/Ccm,0.5,1.2)
        tgt=np.stack([Lf,T[...,1]*sc,T[...,2]*sc],-1); blend(tgt,coatw)
    trimw=m['trim']; wl=np.clip((L-0.30)/0.62,0,1)
    def trim(light,deep,shade=0.0):
        t=deep[None,None,:]+(light-deep)[None,None,:]*wl[...,None]
        t=t.copy(); t[...,0]+= (L-(0.30+0.62*wl))*shade; blend(t,trimw)
    gemw=m['gem']; tasw=m['tas']; cordw=m['cord']
    def jewel(col,wt,shade=0.8):
        Lg=0.42; t=np.stack([col[0]+(L-Lg)*shade+0*C, col[1]*np.ones_like(L)*np.clip(0.7+C/0.12*0.3,0.7,1.1), col[2]*np.ones_like(L)*np.clip(0.7+C/0.12*0.3,0.7,1.1)],-1)
        t[...,0]=np.clip(t[...,0],0.25,0.97); blend(t,wt)
    yn=np.clip((np.arange(h)-m['ytop'])/max(1,(np.nonzero(coatw.sum(1)>2)[0].max()-m['ytop'])),0,1)[:,None]*np.ones((1,w))
    if var=='R1':
        coat(0.22)
        trim(mixl(WHITE,P['soft'],0.45),mixl(WHITE,P['deep'],0.80),0.2)
        jewel(P['strong'],gemw); jewel(P['strong'],tasw); jewel(mixl(WHITE,P['strong'],0.5),cordw,0.3)
    elif var=='R2':
        coat(0,0.12+0.26*yn)
        trim(mixl(WHITE,P['soft'],0.10),mixl(WHITE,P['deep'],0.85),0.15)
        jewel(P['strong'],gemw); jewel(P['strong'],tasw); jewel(mixl(WHITE,P['strong'],0.5),cordw,0.3)
    elif var=='R3':
        coat(0.10)
        trim(WHITE,P['strong']*np.array([1,1,1])-np.array([0.06,0,0]),0.15)
        dk=P['strong']-np.array([0.07,0,0]); dk=dk*np.array([1,1.1,1.1])
        jewel(dk,gemw); jewel(dk,tasw); jewel(mixl(WHITE,P['strong'],0.5),cordw,0.3)
    elif var=='R4':
        coat(0.20)
        trim(mixl(P['strong'],WHITE,0.15)+np.array([0.04,0,0]),P['deep'],0.2)
        jewel(P['strong'],gemw)
        pale=mixl(np.array([0.93,0.04,0.09]),P['soft'],0.25); jewel(pale,tasw,0.7); jewel(np.array([0.90,0.05,0.10]),cordw,0.3)
    elif var in ('F1','F2','F3'):
        Lm,Cm,hm=hex2lch(HEX[cid]); lift=0.08 if yg(hm) else 0.0
        Lt=min(0.86,max(0.70,Lm)); Ct=min(0.095,max(0.05,Cm*0.8))*1.1
        Cn=Ct*np.clip(C/0.125,0.35,1.25); Ln=L+(Lt-0.50)*0.55+lift+0.05
        ht=np.radians(hm); tgt=np.stack([Ln,Cn*np.cos(ht),Cn*np.sin(ht)],-1)
        hoodw=1-ss(m['ytop']+8,m['ytop']+42,np.arange(h)[:,None]*np.ones((1,w)))
        lin=(ss(0.46,0.30,L)*hoodw)                      # the dark hood lining / collar
        k=0.8; blend(tgt,coatw*k)
        if var!='F1':
            up=0.15 if var=='F2' else 0.26
            lt=np.stack([out[...,0]+up*lin*0+0,out[...,1],out[...,2]],-1); lt[...,0]=np.clip(L+(Lt-0.5)*0.55+lift+0.05+up+0.10,0,0.97)
            blend(lt,np.clip(coatw*lin,0,1)*k)
        if var=='F1': trim(mixl(CREAM,P['soft'],0.06),mixl(WHITE,P['deep'],0.9),0.15)
        elif var=='F2': trim(mixl(WHITE,P['soft'],0.10),mixl(WHITE,P['strong'],0.45),0.15)
        else: trim(mixl(WHITE,P['soft'],0.03),mixl(WHITE,P['strong'],0.80)*np.array([1,1,1]),0.1)
        gdeep=P['strong']*np.array([1,1.25,1.25])-np.array([0.12+(0.0 if not yg(hm) else -0.0),0,0]); gdeep[0]=max(gdeep[0],0.45 if not yg(hm) else 0.62)
        jewel(gdeep,gemw,0.9)
        jewel(mixl(WHITE,P['strong'],0.45),tasw,0.8)
        jewel(mixl(WHITE,P['strong'],0.3),cordw,0.3)
    elif var=='R5':
        sk=box(m['skin'],18)>0.02
        hood=1-ss(m['ytop']+0.1*h*0.35,m['ytop']+0.1*h*0.9,np.arange(h)[:,None]*np.ones((1,w)))
        reg=np.clip(np.maximum(hood,sk.astype(float)),0,1)
        reg=box(reg,3)
        coat(0,0.13+0.22*reg)
        trim(mixl(WHITE,P['soft'],0.35),mixl(WHITE,P['strong'],0.75),0.2)
        jewel(P['strong'],gemw); jewel(P['deep'],tasw); jewel(mixl(WHITE,P['strong'],0.45),cordw,0.3)
    res=a.copy(); res[...,:3]=oklab_to_rgb(out)
    # only touch masked pixels (the blend already weights; unmasked keep original rgb exactly)
    any_=np.clip(coatw+trimw+gemw+tasw+cordw,0,1)[...,None]
    res[...,:3]=a[...,:3]*(1-any_)+res[...,:3]*any_
    return res
_cache={}
def load(f):
    if f not in _cache:
        a=np.array(Image.open(CH+f+'.webp').convert('RGBA')).astype(float); _cache[f]=(a,masks(a))
    return _cache[f]
def render(f,cid,var,size):
    a,m=load(f)
    o=a if var=='orig' else apply(a,m,cid,var)
    return Image.fromarray(np.clip(o,0,255).astype(np.uint8),'RGBA').resize(size,Image.LANCZOS)
