import os
import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from ok import *
from PIL import Image
CH=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../apps/web/public/lab/chibi2d/')
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def box(m,r):
    k=2*r+1; p=np.pad(m,((r+1,r),(r+1,r)),mode='edge'); c=p.cumsum(0).cumsum(1)
    H,W=m.shape
    return (c[k:,k:]-c[:H,k:]-c[k:,:W]+c[:H,:W])/(k*k)
def label(mask,minsize=1):
    H,W=mask.shape; lab=np.zeros((H,W),int); n=0; comps=[]
    ys,xs=np.nonzero(mask)
    for y0,x0 in zip(ys,xs):
        if lab[y0,x0]: continue
        n+=1; st=[(y0,x0)]; lab[y0,x0]=n; pts=[]
        while st:
            y,x=st.pop(); pts.append((y,x))
            for dy,dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1)):
                yy,xx=y+dy,x+dx
                if 0<=yy<H and 0<=xx<W and mask[yy,xx] and not lab[yy,xx]: lab[yy,xx]=n; st.append((yy,xx))
        comps.append(pts)
    return lab,comps
def masks(a):
    rgb=a[...,:3]; al=a[...,3]/255.0; L,C,H=lch(rgb); h,w=L.shape
    yy=(np.arange(h)/h)[:,None]*np.ones((1,w))
    d=((H-30+180)%360)-180
    red0=(1-ss(16,30,np.abs(d)))*ss(0.06,0.09,C)*al*ss(0.30,0.34,yy)
    strict=(red0>0.5)&(C>0.105)&(L<0.6)
    _,cs=label(strict); bm=np.zeros((h,w))
    for c in cs:
        if len(c)>400 and np.mean([p[0] for p in c])>0.45*h: bi=np.array(c); bm[bi[:,0],bi[:,1]]=1
    ytop=int(np.nonzero(bm.sum(1)>3)[0].min()); ycut=ss(ytop-42,ytop-34,np.arange(h))[:,None]*np.ones((1,w))
    body=(box(bm,13)>0.004).astype(float)*ycut; wide=(box(bm,18)>0.004).astype(float)*ycut
    red=red0*body
    dc=np.abs(((H-72+180)%360)-180)
    cream=ss(0.70,0.78,L)*ss(0.012,0.03,C)*(1-ss(0.066,0.082,C))*(1-ss(30,45,dc))*wide*al
    nearred=ss(0.03,0.10,box(red,11))
    cream=cream*nearred
    zone=ss(0.05,0.10,box(cream,8))
    trim=np.maximum(cream,red)*zone
    trim=np.maximum(trim,cream)
    coat=red*(1-zone)
    # blue: gem + tassels
    db=np.abs(((H-258+180)%360)-180)
    blue=(1-ss(22,36,db))*ss(0.05,0.075,C)*body*(1-ss(0.62,0.7,yy))*al
    blueloose=(1-ss(38,55,db))*ss(0.02,0.04,C)*al
    lab,comps=label(blue>0.5)
    comps=[c for c in comps if len(c)>12]
    gem=np.zeros((h,w)); tas=np.zeros((h,w)); cord=np.zeros((h,w))
    if comps:
        cy=[np.mean([p[0] for p in c]) for c in comps]; y0g=min(cy)
        gcs=[c for c,y in zip(comps,cy) if y<y0g+0.02*h]; tcs=[c for c,y in zip(comps,cy) if y>=y0g+0.02*h]
        gp=np.array([p for c in gcs for p in c]); gy0,gy1,gx0,gx1=gp[:,0].min(),gp[:,0].max(),gp[:,1].min(),gp[:,1].max()
        yy_,xx_=np.mgrid[0:h,0:w]; cyg,cxg=(gy0+gy1)/2,(gx0+gx1)/2; ry,rx=(gy1-gy0)/2+1.5,(gx1-gx0)/2+1.5
        ell=((yy_-cyg)/ry)**2+((xx_-cxg)/rx)**2<=1.0
        gm=np.zeros((h,w)); gm[gp[:,0],gp[:,1]]=1
        gem=np.maximum(ell*1.0, (box(gm,4)>0.02)*blueloose)*al
        tm=np.zeros((h,w))
        for c in tcs:
            cc=np.array(c)
            for y in np.unique(cc[:,0]):
                xs=cc[cc[:,0]==y,1]; tm[y,xs.min():xs.max()+1]=1
        tas=np.clip(np.maximum(tm,(box(tm,4)>0.02)*blueloose)*al*(1-gem),0,1)
        if tcs:
            cg=np.array([cyg,cxg]); dist=np.full((h,w),1e9)
            for c in tcs:
                cc=np.array(c); top=cc[cc[:,0]<=cc[:,0].min()+3]; p=top.mean(0)
                d2=p-cg; t=np.clip(((yy_-cg[0])*d2[0]+(xx_-cg[1])*d2[1])/(d2@d2+1e-6),0,1)
                dist=np.minimum(dist,np.hypot(yy_-(cg[0]+t*d2[0]),xx_-(cg[1]+t*d2[1])))
            pale=ss(0.50,0.65,L)*(1-ss(0.05,0.075,C))
            cord=(1-ss(5,8,dist))*pale*al*(1-np.maximum(gem,tas))*(1-red)
            trim=trim*(1-cord)
    ink=ss(0.52,0.40,L)*ss(0.045,0.065,C)*(1-ss(25,50,np.abs(((H-30+180)%360)-180)))*(box(bm,45)>0.002)*ss(ytop-27,ytop-21,np.arange(h))[:,None]*al*(1-np.maximum(gem,tas))
    coat=np.clip(np.maximum(coat,ink*(1-zone)),0,1); trim=np.clip(np.maximum(trim,ink*zone),0,1)
    dh=np.abs(((H-26+180)%360)-180)
    yyv=np.arange(h)[:,None]*np.ones((1,w))
    lining=(1-ss(10,18,dh))*ss(0.055,0.075,C)*ss(0.56,0.48,L)*ss(ytop-62,ytop-50,yyv)*(1-ss(ytop+12,ytop+24,yyv))*(box(bm,45)>0.002)*al
    coat=np.clip(np.maximum(coat,lining*(1-trim)),0,1)
    skin=ss(0.45,0.55,L)*(1-ss(18,35,np.abs(((H-55+180)%360)-180)))*ss(0.04,0.06,C)*al*(np.arange(h)[:,None]>ytop)
    return dict(skin=skin,ytop=ytop,coat=coat,trim=np.clip(trim,0,1),gem=gem,tas=tas,cord=cord)
if __name__=='__main__':
    ids=['d03','d05','e01','e02','e03','e04','e05','e07','e09','e10','e11','e12']
    cw,ch=256,384; sh=Image.new('RGB',(cw*6,ch*2),(236,230,244))
    for i,f in enumerate(ids):
        im=Image.open(CH+f+'.webp').convert('RGBA'); a=np.array(im).astype(float); m=masks(a)
        out=a[...,:3]*0.35+255*0.65*(a[...,3:4]/255)*0+0
        col={'coat':(255,60,60),'trim':(60,200,60),'gem':(40,80,255),'tas':(255,200,0),'cord':(255,0,255)}
        base=a[...,:3]*0.45+np.array([236,230,244])*0.55*(1-a[...,3:4]/255)+0
        for k,c in col.items(): base=base*(1-m[k][...,None]*0.7)+np.array(c)*m[k][...,None]*0.7
        t=Image.fromarray(np.clip(base,0,255).astype(np.uint8)).resize((cw,ch)); sh.paste(t,((i%6)*cw,(i//6)*ch))
        if f=='e01': Image.fromarray(np.clip(base,0,255).astype(np.uint8)).crop((60,260,460,640)).resize((800,760)).save('rv_e01_dbg.png')
    sh.save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../design/spec/moon-core/member-color/robe-variants/masks-all-12.png'))
