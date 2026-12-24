from .rm import *
FIX,ROBE,TRIM,BOOT,EAR,FORE,CHEEK,BLUSH,TAIL=range(9)
NAMES=['fixed','robe','trim','boot','ear','forehead','cheek','blush','tail']
def grid(shape):
    H,W=shape; return np.mgrid[0:H,0:W]
def hwin(h,a,b):
    return (h>=a)&(h<=b) if a<=b else (h>=a)|(h<=b)
def box(shape,y0,y1,x0,x1):
    m=np.zeros(shape,bool); m[y0:y1,x0:x1]=True; return m
def dil(m,r): return morph(m,'d',r) if r>0 else m
def ero(m,r): return morph(m,'e',r) if r>0 else m
def grow(seed,loose,n):
    m=seed.copy()
    for _ in range(n): m=dil(m,1)&(loose|seed)
    return m
def keep_big(m,minpx):
    lab,n=cc(m)
    if n==0: return m
    cnt=np.bincount(lab.ravel()); keep=cnt>=minpx; keep[0]=False
    return keep[lab]
def fill_small_holes(m,maxpx):
    inv=~m; return ~keep_big(inv,maxpx)|m
def base_masks(rgb):
    L,C,h=lch(rgb); Y,X=grid(L.shape); return L,C,h,Y,X
def common_split(T,Y,yBoot,roi_robe,r=7):
    """T tinted mask (robe+trim lines+boot). returns robe, trimlines, boot"""
    boot=T&(Y>=yBoot)
    body=T&(Y<yBoot)&roi_robe
    core=opening(body,r)
    core=keep_big(core,3000)
    return core,body&~core,boot

def robe_trim_boot(rgb,hr,cmin,yBoot,robe_box,orn_box,cream_L=0.86,gold_hue=None,k=8,tl=(70,160),thick=7,loose_c=0.02,extra_trim_hue=None,excl=(),boot_x=(150,880),lmin=0.0,ltint_c=None,boot_hr=None,boot_c=None,boot_lo=None,exbox=(),lt_direct=False,lt_h=None,lt_L=0.8,cand_all=False,cand_not=None,excl_trim=(),rg=None):
    """generic: tinted T by hue window hr; trim via closing of non-tinted light pixels (cream/gold)."""
    L,C,h,Y,X=base_masks(rgb); sh=L.shape
    y0,y1,x0,x1=robe_box
    rb=box(sh,y0,y1,x0,x1)
    ex=np.zeros(sh,bool)
    for e in excl: ex|=ell(sh,*e)
    ext=np.zeros(sh,bool)
    for e in excl_trim: ext|=ell(sh,*e)
    exb=np.zeros(sh,bool)
    for (a0,a1,b0,b1) in exbox: exb[a0:a1,b0:b1]=True
    ex|=exb
    T=hwin(h,hr[0],hr[1])&(C>cmin)&(Y>y0)&~ex&(L>lmin)
    Tl=hwin(h,tl[0],tl[1])&(C>loose_c)&(Y>y0)&~ex&(L>lmin)
    T=grow(T,Tl,2)
    boot=T&(Y>=yBoot)&(X>boot_x[0])&(X<boot_x[1])
    if boot_hr is not None:
        bs=hwin(h,*boot_hr)&(C>boot_c)&(Y>=yBoot)&(X>boot_x[0])&(X<boot_x[1])&~ex&(L>0.45)
        bl=hwin(h,*(boot_lo or boot_hr))&(C>boot_c*0.6)&(Y>=yBoot)&(X>boot_x[0])&(X<boot_x[1])&~ex&(L>0.45)
        boot=grow(bs,bl,2)
    body=T&(Y<yBoot)&rb
    light=(L>cream_L-0.04)&~T
    fur=dil(opening(light&rb,thick),3)
    if cand_all:
        bgc=(L>0.955)&(C<0.04)
        lab_,n_=cc(bgc); ids_=np.unique(np.concatenate([lab_[0,:],lab_[-1,:],lab_[:,0],lab_[:,-1]])); ids_=ids_[ids_>0]
        fur=dil(np.isin(lab_,ids_),2)
    oy0,oy1,ox0,ox1=orn_box
    orn=box(sh,oy0,oy1,ox0,ox1)&~T&(L>0.55)
    orn=dil(orn,2)|ex
    creamline=light&rb&~fur&~orn&(Y<yBoot)
    cl=closing(creamline,k)
    trim=cl&(((L>0.55)&~ex&~ext&~(cand_not(h,C,L) if cand_not else False)) if cand_all else (T|creamline))&rb&~orn&(Y<yBoot)
    trim=trim&~fur&(dil(T,40) if cand_all else dil(T,2))
    if ltint_c is not None:
        lt=hwin(h,*(lt_h or hr))&(C>ltint_c)&(L>lt_L)&rb&(Y<yBoot)&~ex&~T
        lt=keep_big(lt,40)
        trim=grow(trim,lt|trim,40)
        if lt_direct: trim|=lt&~orn
        trim=closing(trim,2)&~ex
    core=keep_big(opening(body,9),3000)
    orn2=box(sh,oy0,oy1,ox0,ox1)&~core&~trim
    robe=body&~trim&~orn2
    trim=trim&~orn2
    robe=keep_big(robe,6000); trim=keep_big(trim,900); boot=keep_big(boot,150)
    T=T
    if rg is not None:
        Tg=hwin(h,*rg[0])&(C>rg[1])&rb&~trim&~ex&(L>0.3)&(Y<yBoot)
        robe=grow(robe,Tg,rg[2])&~trim&~ex
        robe|=keep_big(Tg&~robe,40)
    return dict(L=L,C=C,h=h,Y=Y,X=X,T=T,robe=robe,trim=trim,boot=boot,orn=orn,fur=fur)

def ell(shape,cy,cx,ry,rx):
    Y,X=grid(shape); return ((Y-cy)/ry)**2+((X-cx)/rx)**2<=1
def blush_mask(rgb,centers,ry,rx,Lmin=0.8,Lmax=0.94,amin=0.02,hmax=None):
    L,a,b=oklab(rgb); sh=L.shape
    z=np.zeros(sh,bool)
    for cy,cx in centers: z|=ell(sh,cy,cx,ry,rx)
    m=z&(L>Lmin)&(L<Lmax)&(a>amin)
    m=closing(opening(m,1),2)&z
    return keep_big(m,200)

def soft_blush(rgb,centers,ry,rx,Lmin=0.84,amin=0.022,lamin=0.012,Lmax=0.95,grow_n=7):
    L,a,b=oklab(rgb); sh=L.shape
    z=np.zeros(sh,bool)
    for cy,cx in centers: z|=ell(sh,cy,cx,ry,rx)
    core=blush_mask(rgb,centers,ry,rx,Lmin,Lmax,amin)
    loose=z&(L>Lmin+0.01)&(L<Lmax+0.02)&(a>lamin)
    return grow(core,loose,grow_n)
def tint_mask(rgb,hr,cmin,loose_h,loose_c,box_,Lmin=0.3,Lmax=1.0,n=2):
    L,C,h,Y,X=base_masks(rgb)
    z=box(L.shape,*box_)
    s=hwin(h,*hr)&(C>cmin)&(L>Lmin)&(L<Lmax)&z
    lo=hwin(h,*loose_h)&(C>loose_c)&(L>Lmin)&z
    return grow(s,lo,n)

def save_map(lab,path):
    im=Image.fromarray(lab.astype(np.uint8),'P')
    pal=[]
    viz=[(255,255,255),(255,0,255),(0,200,255),(255,160,0),(0,255,0),(255,60,60),(255,255,0),(60,60,255),(160,80,0)]
    for i in range(256):
        if i<9: pal+= [20+i*26, viz[i][1], viz[i][2]] if i else [20,20,20]
        else: pal+=[0,0,0]
    # map must have R = 20+26*id exactly; G,B just for human viewing
    im.putpalette(pal)
    im.save(path,optimize=True)

def ell_tint(rgb,hr,cmin,loose_h,loose_c,centers,ry,rx,Lmin=0.7,n=3,minpx=60):
    L,C,h,Y,X=base_masks(rgb); sh=L.shape
    z=np.zeros(sh,bool)
    for cy,cx in centers: z|=ell(sh,cy,cx,ry,rx)
    s=hwin(h,*hr)&(C>cmin)&(L>Lmin)&z
    lo=hwin(h,*loose_h)&(C>loose_c)&(L>Lmin)&z
    return keep_big(grow(s,lo,n),minpx)

def comp_trim(rgb,r,rb_box,seed_open=9,Lmin=0.5,erode=1,exbox=()):
    """trim by outline-bounded connected component: non-dark pixels connected to the robe core without crossing the dark outline"""
    L,C,h,Y,X=base_masks(rgb); sh=L.shape
    y0,y1,x0,x1=rb_box
    rb=box(sh,y0,y1,x0,x1)
    bg=(L>0.972)&(C<0.03)
    nd=(L>Lmin)&~bg&rb
    for (a0,a1,b0,b1) in exbox: nd[a0:a1,b0:b1]=False
    core=keep_big(opening(r['robe'],seed_open),3000)
    nd_e=ero(nd,erode)
    lab,n=cc(nd_e)
    ids=np.unique(lab[core&nd_e]); ids=ids[ids>0]
    comp=np.isin(lab,ids)
    comp=dil(comp,erode)&nd
    return comp
