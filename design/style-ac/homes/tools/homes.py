import sys, json, math, numpy as np
from st import *
PAL='/home/user/obolo_order/design/style-ac/palm/'
PUB='/tmp/claude-0/wt-homes/apps/web/public/'
OUT='/tmp/claude-0/homes-work/out/'
import os; os.makedirs(OUT,exist_ok=True)
def F(k,pose='stand'): return f'{PAL}{pose}/{M[k]}.alpha.png'
def note_icon(sz=220,col=(190,150,255)):
    im=Image.new('RGBA',(sz,sz)); d=ImageDraw.Draw(im); s=sz/220
    d.ellipse((40*s,140*s,100*s,185*s),fill=col+(255,)); d.ellipse((120*s,120*s,180*s,165*s),fill=col+(255,))
    d.rectangle((90*s,40*s,100*s,165*s),fill=col+(255,)); d.rectangle((170*s,25*s,180*s,145*s),fill=col+(255,))
    d.polygon([(90*s,40*s),(180*s,25*s),(180*s,55*s),(90*s,70*s)],fill=col+(255,))
    return im
def card(path,sz=240,play=False):
    c=Image.open(path).convert('RGB').resize((sz,int(sz*0.62))) if play else Image.open(path).convert('RGB').resize((sz,sz))
    im=Image.new('RGBA',(c.width+16,c.height+16),(240,220,170,255) if not play else (30,20,40,255)); im.paste(c,(8,8))
    if play:
        d=ImageDraw.Draw(im); cx,cy=im.width/2,im.height/2; r=c.height*0.22
        d.ellipse((cx-r*1.3,cy-r*1.3,cx+r*1.3,cy+r*1.3),fill=(0,0,0,140)); d.polygon([(cx-r*0.5,cy-r*0.8),(cx-r*0.5,cy+r*0.8),(cx+r*0.9,cy)],fill=(255,255,255,240))
    return im.rotate(-8,expand=True,resample=Image.BICUBIC)
SP=lambda n:Image.open(PUB+f'planet-home/{n}.webp').convert('RGBA')
ITEMS={'crystal':lambda:Image.open(PUB+'atelier/crystal.webp').convert('RGBA'),
 'kororin':lambda:SP('kor-03'),'art':lambda:card(PUB+'art/cover-forest.jpg'),
 'ship':lambda:SP('sp-ship'),'movie':lambda:card(PUB+'art/cover-city.jpg',play=True),
 'radio':lambda:SP('sp-radio'),'balloon':lambda:SP('sp-balloon'),'book':lambda:SP('sp-book'),'bubble':lambda:SP('sp-bubble')}
ITEM_JA={'crystal':'水晶（作る魔法）','kororin':'コロリン','art':'アート','ship':'音船（曲）','movie':'映像','radio':'電波（番組）','balloon':'気球（グッズ）','book':'光る本（物語）','bubble':'泡（ゲーム）'}
def glow(bg,cx,cy,r,col=(255,230,170),k=170):
    g=Image.new('RGBA',bg.size,(0,0,0,0)); ImageDraw.Draw(g).ellipse((cx-r,cy-r,cx+r,cy+r),fill=col+(k,))
    bg.alpha_composite(g.filter(ImageFilter.GaussianBlur(max(1,r/2.2))))
def anchor_px(path,cx,feet,h,flip):
    im=Image.open(path).convert('RGBA'); d=json.load(open(path.replace('.alpha.png','.palm.json')))
    bb=im.getchannel('A').point(lambda a:255 if a>24 else 0).getbbox(); s=h/(bb[3]-bb[1]); w=(bb[2]-bb[0])*s
    ax=(d['x']*im.width-bb[0])*s; ay=(d['y']*im.height-bb[1])*s
    if flip: ax=w-ax
    return cx-w/2+ax, feet-h+ay, d['size']*im.width*s
def item(bg,kind,x,y,hs,gc):
    it=trim(ITEMS[kind]()); sz=max(16,hs*2.0)
    sc=sz/max(it.size); it=it.resize((max(1,round(it.width*sc)),max(1,round(it.height*sc))),Image.LANCZOS)
    glow(bg,x,y,sz*0.75,gc); bg.alpha_composite(it,(round(x-it.width/2),round(y-it.height/2)))
def put(bg,path,cx,feet,h,kind,rim,flip=False,haze=0,blur=0,shadow=True):
    ax,ay,hs=anchor_px(path,cx,feet,h,flip)
    bg,box=place(bg,Image.open(path),cx,feet,h,haze=haze,blur=blur,shadow=shadow,flip=flip,rim=rim,rim_k=0.75)
    if kind: item(bg,kind,ax,ay-hs*0.4,hs,rim)
    return bg
def solid(im,t=60):
    a=np.asarray(im.convert('RGBA')).copy(); a[...,3]=np.where(a[...,3]<t,0,a[...,3]); return Image.fromarray(a,'RGBA')
def bust(k,frac=0.42):
    im=trim(solid(Image.open(F(k)))); im=im.crop((0,0,im.width,int(im.height*frac)))
    # centre on the head: crop width around the top-most opaque columns
    A=np.asarray(im.getchannel('A'))>0; top=A[:max(4,int(im.height*0.25))].any(0); xs=np.nonzero(top)[0]
    cx=int(xs.mean()) if len(xs) else im.width//2; w=min(im.width,int(im.height*1.0))
    x0=max(0,min(im.width-w,cx-w//2)); return im.crop((x0,0,x0+w,im.height))
def fit(im,w,h):
    s=max(w/im.width,h/im.height); im=im.resize((round(im.width*s),round(im.height*s)),Image.LANCZOS)
    x=(im.width-w)//2; return im.crop((x,0,x+w,h))
def over(bg,im,x,y,mask=None,alpha=1.0,mode='normal'):
    L=Image.new('RGBA',bg.size,(0,0,0,0)); 
    if mask is not None:
        a=np.asarray(im).astype(np.float32); a[...,3]*=np.asarray(mask).astype(np.float32)/255; im=Image.fromarray(a.astype(np.uint8),'RGBA')
    if alpha<1: a=np.asarray(im).astype(np.float32); a[...,3]*=alpha; im=Image.fromarray(a.astype(np.uint8),'RGBA')
    L.alpha_composite(im,(int(x),int(y)))
    if mode=='screen':
        b=np.asarray(bg).astype(np.float32)/255; l=np.asarray(L).astype(np.float32)/255; al=l[...,3:4]
        s=1-(1-b[...,:3])*(1-l[...,:3]); b[...,:3]=b[...,:3]*(1-al)+s*al
        return Image.fromarray((b*255).astype(np.uint8),'RGBA')
    bg.alpha_composite(L); return bg
def circle_mask(w,h,feather=4):
    m=Image.new('L',(w,h),0); ImageDraw.Draw(m).ellipse((0,0,w-1,h-1),fill=255); return m.filter(ImageFilter.GaussianBlur(feather))
# --- D forms ---
def D_stained(bg,k,box):
    x0,y0,x1,y1=box; w,h=x1-x0,y1-y0
    can=Image.new('RGB',(w,h)); g=np.linspace(0,1,h)[:,None,None]
    can=Image.fromarray((np.array([40,60,150])*(1-g)+np.array([90,50,150])*g+np.zeros((h,w,3))).astype(np.uint8))
    b=bust(k,0.42); sc=w*1.25/b.width; b=b.resize((round(b.width*sc),round(b.height*sc)),Image.LANCZOS)
    can=can.convert('RGBA'); can.alpha_composite(b,((w-b.width)//2,int(h*0.30))); can=can.convert('RGB')
    a=np.asarray(can).astype(np.float32); m=a.mean(-1,keepdims=True); a=np.clip(m+(a-m)*1.6,0,255)*1.1
    rng=np.random.default_rng(7); n=int(w*h/140); seeds=np.c_[rng.uniform(0,w,n),rng.uniform(0,h,n)]
    yy,xx=np.mgrid[0:h,0:w]; best=np.full((h,w),1e9); lab=np.zeros((h,w),int); sec=np.full((h,w),1e9)
    for i,(sx,sy) in enumerate(seeds):
        d=(xx-sx)**2+(yy-sy)**2; nb=d<best; sec=np.where(nb,best,np.minimum(sec,d)); lab=np.where(nb,i,lab); best=np.where(nb,d,best)
    out=np.zeros_like(a)
    for c in range(3):
        sums=np.bincount(lab.ravel(),a[...,c].ravel(),n); cnt=np.bincount(lab.ravel(),None,n)+1e-6; out[...,c]=(sums/cnt)[lab]
    edge=(np.sqrt(sec)-np.sqrt(best))<1.6
    out[edge]=[25,22,40]
    glowc=np.exp(-(((xx-w/2)/(w*0.6))**2+((yy-h*0.45)/(h*0.6))**2))[...,None]; out=np.clip(out*(0.85+0.45*glowc),0,255)
    im=Image.fromarray(out.astype(np.uint8)).convert('RGBA')
    mk=Image.new('L',(w,h),0); dm=ImageDraw.Draw(mk); dm.rectangle((0,int(w*0.5),w,h),fill=255); dm.ellipse((0,0,w,w),fill=255)
    mk=mk.filter(ImageFilter.GaussianBlur(1.5))
    glow(bg,x0+w/2,y0+h/2,max(w,h)*0.6,(170,190,255),120)
    bg=over(bg,im,x0,y0,mk,0.95)
    fr=Image.new('RGBA',bg.size,(0,0,0,0)); d=ImageDraw.Draw(fr); d.rectangle((x0,y0+int(w*0.5),x1,y1),outline=(225,230,255,200),width=4); d.arc((x0,y0,x1,y0+w),180,360,fill=(225,230,255,200),width=4)
    bg.alpha_composite(fr); return bg
def D_label(bg,k,cx,cy,r):
    b=fit(bust(k,0.3),2*r,2*r).convert('RGBA')
    a=np.asarray(b).astype(np.float32); a[...,:3]=a[...,:3]*0.9+np.array([255,225,200])*0.1; b=Image.fromarray(a.astype(np.uint8))
    bg=over(bg,Image.new('RGBA',(2*r,2*r),(250,236,215,255)),cx-r,cy-r,circle_mask(2*r,2*r,2))
    bg=over(bg,b,cx-r,cy-r,circle_mask(2*r,2*r,3))
    d=ImageDraw.Draw(bg); d.ellipse((cx-5,cy-5,cx+5,cy+5),fill=(40,30,30,255)); glow(bg,cx,cy,r*1.3,(255,220,240),60); return bg
def D_screen(bg,k,quad):
    w,h=600,440; b=fit(bust(k,0.45),w,h).convert('RGB')
    a=np.asarray(b).astype(np.float32); a=a*0.8+np.array([200,150,255])*0.2; a[::4]*=0.88; b=Image.fromarray(a.clip(0,255).astype(np.uint8)).convert('RGBA')
    # perspective: quad TL,TR,BR,BL
    src=[(0,0),(w,0),(w,h),(0,h)]
    A=[];B=[]
    for (x,y),(X,Y) in zip(quad,src):
        A.append([x,y,1,0,0,0,-X*x,-X*y]); A.append([0,0,0,x,y,1,-Y*x,-Y*y]); B+= [X,Y]
    co=np.linalg.solve(np.array(A),np.array(B))
    base=Image.new('RGBA',(w,h),(70,35,95,255)); base.alpha_composite(b); b=base
    a=np.asarray(b).astype(np.float32); a[::4,:,:3]*=0.85; b=Image.fromarray(a.astype(np.uint8),'RGBA')
    t=b.transform(bg.size,Image.PERSPECTIVE,tuple(co),Image.BICUBIC)
    xs=[p[0] for p in quad]; ys=[p[1] for p in quad]; glow(bg,sum(xs)/4,sum(ys)/4,(max(xs)-min(xs))*0.6,(255,170,230),90)
    return over(bg,t,0,0,None,0.93)
def D_emblem(bg,k,cx,cy,r):
    b=fit(bust(k,0.32),2*r,2*r).convert('RGB'); a=np.asarray(b).astype(np.float32)
    a=a*0.85+np.array([255,225,215])*0.2; b=Image.fromarray(a.astype(np.uint8)).convert('RGBA')
    return over(bg,b,cx-r,cy-r,circle_mask(2*r,2*r,3),0.95)
def D_page(bg,k,box):
    x0,y0,x1,y1=box; w,h=x1-x0,y1-y0
    b=fit(bust(k,0.45),w,h).convert('L'); E=b.filter(ImageFilter.FIND_EDGES)
    from PIL import ImageOps
    g=ImageOps.autocontrast(b); ink=np.asarray(g).astype(np.float32)/255
    rgb=np.stack([ink*200+40,ink*160+40,ink*110+30],-1)
    m=Image.new('L',(w,h),255).filter(ImageFilter.GaussianBlur(1)); mm=np.asarray(fit(bust(k,0.45),w,h).getchannel('A'))
    im=Image.fromarray(rgb.astype(np.uint8)).convert('RGBA'); 
    return over(bg,im,x0,y0,Image.fromarray(mm),0.8)
def D_bubble(bg,k,cx,cy,r):
    R=int(0.86*r); b=fit(bust(k,0.32),2*R,2*R).convert('RGBA')
    a=np.asarray(b).astype(np.float32); a[...,:3]=a[...,:3]*0.85+np.array([150,210,255])*0.15; b=Image.fromarray(a.astype(np.uint8),'RGBA')
    bg=over(bg,b,cx-R,cy-R,circle_mask(2*R,2*R,10),0.9)
    hl=Image.new('RGBA',bg.size,(0,0,0,0)); d=ImageDraw.Draw(hl); d.ellipse((cx-r*0.7,cy-r*0.85,cx-r*0.1,cy-r*0.45),fill=(255,255,255,90))
    d.ellipse((cx-r,cy-r,cx+r,cy+r),outline=(190,220,255,140),width=6)
    bg.alpha_composite(hl.filter(ImageFilter.GaussianBlur(6))); return bg
def D_reflect(bg,k,cx,top,h):
    im=trim(solid(Image.open(F(k)))).transpose(Image.FLIP_TOP_BOTTOM); s=h/im.height; im=im.resize((round(im.width*s),round(h)))
    a=np.asarray(im).astype(np.float32); H_,W_=a.shape[:2]
    yy=np.arange(H_)[:,None]; shift=(np.sin(yy/6.0)*3*(yy/H_+0.3)).astype(int)
    out=np.zeros_like(a)
    for y in range(H_): out[y]=np.roll(a[y],shift[y,0],axis=0)
    out[...,:3]=out[...,:3]*0.7+np.array([120,210,230])*0.3; out[...,3]*=np.linspace(0.75,0.15,H_)[:,None]
    return over(bg,Image.fromarray(out.astype(np.uint8),'RGBA'),cx-W_/2,top)
def D_light(bg,k,cx,top,h):
    im=trim(solid(Image.open(F(k)))); s=h/im.height; im=im.resize((round(im.width*s),round(h)))
    a=np.asarray(im).astype(np.float32); L=a[...,:3].mean(-1,keepdims=True)/255
    a[...,:3]=np.array([255,205,130])*(0.55+0.8*L); a[...,3]*=0.8
    g=Image.fromarray(a.clip(0,255).astype(np.uint8),'RGBA')
    halo=g.filter(ImageFilter.GaussianBlur(18))
    bg=over(bg,halo,cx-im.width/2,top,None,1.0,'screen'); return over(bg,g,cx-im.width/2,top,None,0.9,'screen')
def constellation(bg,k,cx,top,h,col=(170,200,255)):
    im=trim(Image.open(F(k)).convert('RGBA')); s=h/im.height; im=im.resize((round(im.width*s),round(h)))
    A=np.asarray(im.getchannel('A'))>128
    E=np.asarray(Image.fromarray((A*255).astype(np.uint8)).filter(ImageFilter.FIND_EDGES))>0
    ys,xs=np.nonzero(E); rng=np.random.default_rng(3); cell=max(8,int(h/16)); seen={}
    for x,y in zip(xs,ys): seen.setdefault((x//cell,y//cell),(x,y))
    pts=list(seen.values()); x0=cx-im.width/2; L=Image.new('RGBA',bg.size,(0,0,0,0)); d=ImageDraw.Draw(L)
    ghost=im.copy(); a=np.asarray(ghost).astype(np.float32); a[...,:3]=a[...,:3]*0.25+np.array(col)*0.75; a[...,3]*=0.22
    L.alpha_composite(Image.fromarray(a.astype(np.uint8),'RGBA'),(round(x0),round(top))); P=np.array(pts,dtype=float)
    for i,p in enumerate(P):
        dd=np.hypot(*(P-p).T); dd[i]=1e9
        for j in np.argsort(dd)[:2]:
            if dd[j]<cell*2.2: d.line((x0+p[0],top+p[1],x0+P[j][0],top+P[j][1]),fill=col+(120,),width=max(1,int(h/400)))
    for p in pts:
        r=rng.uniform(1.5,3.5)*max(1,h/500); d.ellipse((x0+p[0]-r,top+p[1]-r,x0+p[0]+r,top+p[1]+r),fill=(235,242,255,255))
    bg.alpha_composite(L.filter(ImageFilter.GaussianBlur(max(2,h/150)))); bg.alpha_composite(L); return bg

def D_mirage(bg,k,cx,cy,r):
    b=fit(bust(k,0.32),2*r,2*r).convert('RGBA'); a=np.asarray(b).astype(np.float32); H_,W_=a.shape[:2]
    out=a.copy()
    for y in range(H_): out[y]=np.roll(a[y],int(np.sin(y/5.0)*3),axis=0)
    out[...,:3]=out[...,:3]*0.8+np.array([150,230,240])*0.2
    yy,xx=np.mgrid[0:H_,0:W_]; e=np.clip(1.25-np.hypot((xx-W_/2)/(W_/2),(yy-H_/2)/(H_/2)),0,1)
    out[...,3]*=e*0.8
    glow(bg,cx,cy,r*1.1,(200,250,255),70)
    return over(bg,Image.fromarray(out.astype(np.uint8),'RGBA'),cx-r,cy-r)
