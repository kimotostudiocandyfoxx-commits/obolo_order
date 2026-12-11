import sys, json, glob, math, numpy as np
sys.path.insert(0,'/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/style-ac/work')
from comp import *
import comp
SP='/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/palm/'
P=sys.argv[1]  # palm dir (design/style-ac/palm)
PUB='/tmp/claude-0/wt-palm/apps/web/public/'
STG='/home/user/obolo_order/design/style-ac/patterns/stage/'
PAIR={'p1':'p1-teen-girl__oracle','p2':'p2-teen-boy__street','p3':'p3-woman-20s__navigator','p4':'p4-man-20s__battlemage','p5':'p5-woman-40s__alchemist','p6':'p6-man-50s__archmage','p7':'p7-woman-70s__monk','p8':'p8-nb-20s__bard'}
def note_icon(sz=220,col=(190,150,255)):
    im=Image.new('RGBA',(sz,sz)); d=ImageDraw.Draw(im); s=sz/220
    d.ellipse((40*s,140*s,100*s,185*s),fill=col+(255,)); d.ellipse((120*s,120*s,180*s,165*s),fill=col+(255,))
    d.rectangle((90*s,40*s,100*s,165*s),fill=col+(255,)); d.rectangle((170*s,25*s,180*s,145*s),fill=col+(255,))
    d.polygon([(90*s,40*s),(180*s,25*s),(180*s,55*s),(90*s,70*s)],fill=col+(255,))
    return im
def card(path,sz=240):
    c=Image.open(path).convert('RGB').resize((sz,sz)); im=Image.new('RGBA',(sz+16,sz+16),(240,220,170,255)); im.paste(c,(8,8))
    return im.rotate(-8,expand=True,resample=Image.BICUBIC)
ITEMS={'kororin':lambda:Image.open(PUB+'planet-home/kor-03.webp').convert('RGBA'),
       'crystal':lambda:Image.open(PUB+'atelier/crystal.webp').convert('RGBA'),
       'art':lambda:card(PUB+'art/cover-moon.jpg'),
       'note':lambda:note_icon(),
       'gem':lambda:Image.open(PUB+'planet-home/ballc-gold.webp').convert('RGBA')}
ITEM_JA={'kororin':'コロリン','crystal':'水晶','art':'アートの魔法','note':'音の魔法','gem':'光の玉'}
def glow(bg,cx,cy,r,col=(255,230,170),k=170):
    g=Image.new('RGBA',bg.size,(0,0,0,0)); ImageDraw.Draw(g).ellipse((cx-r,cy-r,cx+r,cy+r),fill=col+(k,))
    bg.alpha_composite(g.filter(ImageFilter.GaussianBlur(r/2.2)))
def anchor_px(path,cx,feet,h,flip):
    im=Image.open(path).convert('RGBA'); d=json.load(open(path.replace('.alpha.png','.palm.json')))
    bb=im.getchannel('A').point(lambda a:255 if a>24 else 0).getbbox(); s=h/(bb[3]-bb[1]); w=(bb[2]-bb[0])*s
    ax=(d['x']*im.width-bb[0])*s; ay=(d['y']*im.height-bb[1])*s
    if flip: ax=w-ax
    return cx-w/2+ax, feet-h+ay, d['size']*im.width*s, d
def item(bg,kind,x,y,hs):
    it=ITEMS[kind](); sz=max(18,hs*2.0); it=trim(it) if it.mode=='RGBA' else it
    sc=sz/max(it.size); it=it.resize((max(1,round(it.width*sc)),max(1,round(it.height*sc))),Image.LANCZOS)
    glow(bg,x,y,sz*0.75)
    bg.alpha_composite(it,(round(x-it.width/2),round(y-it.height/2)))
def put(bg,path,cx,feet,h,kind,flip=False,haze=0,blur=0,shadow=True):
    ax,ay,hs,d=anchor_px(path,cx,feet,h,flip)
    bg,box=place(bg,Image.open(path),cx,feet,h,haze=haze,blur=blur,shadow=shadow,flip=flip)
    if kind: item(bg,kind,ax,ay-hs*0.4,hs)
    return bg,box,d
def constellation(bg,path,cx,top,h,kind,col=(170,200,255)):
    im=trim(Image.open(path).convert('RGBA')); s=h/im.height; im=im.resize((round(im.width*s),round(h)))
    A=np.asarray(im.getchannel('A'))>128
    E=np.asarray(Image.fromarray((A*255).astype(np.uint8)).filter(ImageFilter.FIND_EDGES))>0
    ys,xs=np.nonzero(E); rng=np.random.default_rng(3)
    # spread stars evenly along the outline (grid thinning)
    cell=max(8,int(h/16)); seen={}; 
    for x,y in zip(xs,ys): seen.setdefault((x//cell,y//cell),(x,y))
    pts=list(seen.values())
    x0=cx-im.width/2; L=Image.new('RGBA',bg.size,(0,0,0,0)); d=ImageDraw.Draw(L)
    ghost=im.copy(); a=np.asarray(ghost).astype(np.float32); a[...,:3]=a[...,:3]*0.25+np.array(col)*0.75; a[...,3]*=0.13
    L.alpha_composite(Image.fromarray(a.astype(np.uint8),'RGBA'),(round(x0),round(top)))
    P=np.array(pts,dtype=float)
    for i,p in enumerate(P):
        dd=np.hypot(*(P-p).T); dd[i]=1e9
        for j in np.argsort(dd)[:2]:
            if dd[j]<cell*2.2: d.line((x0+p[0],top+p[1],x0+P[j][0],top+P[j][1]),fill=col+(120,),width=max(1,int(h/400)))
    for p in pts:
        r=rng.uniform(1.5,3.5)*max(1,h/500); d.ellipse((x0+p[0]-r,top+p[1]-r,x0+p[0]+r,top+p[1]+r),fill=(235,242,255,255))
    bg.alpha_composite(L.filter(ImageFilter.GaussianBlur(max(2,h/150)))); bg.alpha_composite(L)
    ax,ay,hs,_=anchor_px(path,cx,top+h,h,False)
    item(bg,kind,ax,ay-hs*0.4,hs)
    return bg
def F(k,pose='stand'): return f'{P}/{pose}/{PAIR[k]}.alpha.png'
def moon():
    bg=stage(STG+'moon-temple-c.jpg'); labs=[]
    bg,b,_=put(bg,F('p8','fly'),600,420,200,'note',flip=True,haze=.35,blur=.5,shadow=False); labs.append(('るい',600,420,COL['p8']))
    bg,b,_=put(bg,F('p1','fly'),230,640,260,'gem',haze=.1,shadow=False); labs.append(('みお',230,640,COL['p1']))
    bg,b,_=put(bg,F('p3'),560,1090,170,'crystal',flip=True,haze=.35,blur=.4); labs.append(('あや',560,1094,COL['p3']))
    bg,b,_=put(bg,F('p7'),470,1260,330,'kororin',flip=True,haze=.15); labs.append(('ふみえ',470,1264,COL['p7']))
    bg,b,_=put(bg,F('p6'),190,1840,960,'art'); labs.append(('ひろし',190,1150,COL['p6']))
    return ui(labels(bg,labs),'月の神殿').convert('RGB')
def jupiter():
    bg=stage(STG+'jupiter-forest-c.jpg'); labs=[]
    bg=constellation(bg,F('p5'),560,150,330,'gem'); labs.append(('まゆみ',560,490,COL['p5']))
    bg,b,_=put(bg,F('p2','fly'),210,520,230,'kororin',haze=.15,shadow=False); labs.append(('そうた',210,520,COL['p2']))
    bg,b,_=put(bg,F('p4'),470,1050,170,'note',flip=True,haze=.35,blur=.4); labs.append(('けんと',470,1054,COL['p4']))
    bg,b,_=put(bg,F('p3'),300,1270,350,'crystal',haze=.12); labs.append(('あや',300,1274,COL['p3']))
    bg,b,_=put(bg,F('p6'),600,1860,980,'art',flip=True); labs.append(('ひろし',600,1150,COL['p6']))
    return ui(labels(bg,labs),'木星').convert('RGB')
def reuse(k='p3'):
    # one persona → standing / flying / constellation, item swapped per planet
    tiles=[]
    for title,stg,mode,kind in [('月・立つ：水晶',STG+'moon-temple-c.jpg','stand','crystal'),('月・飛ぶ：コロリン',STG+'moon-temple.jpg','fly','kororin'),('木星・星座：光の玉',STG+'jupiter-forest-c.jpg','const','gem'),('木星・立つ：音',STG+'jupiter-forest.jpg','stand','note')]:
        bg=stage(stg)
        if mode=='stand': bg,_,_=put(bg,F(k),W/2,1600,1350,kind)
        elif mode=='fly': bg,_,_=put(bg,F(k,'fly'),W/2,1150,560,kind,shadow=False)
        else:
            dk=Image.new('RGBA',bg.size,(5,8,25,120)); bg.alpha_composite(dk); bg=constellation(bg,F(k),W/2,260,1150,kind)
        t=bg.convert('RGB').resize((390,845)); d=ImageDraw.Draw(t); f=font(28); w=d.textlength(title,font=f)
        d.rounded_rectangle(((390-w)/2-14,14,(390+w)/2+14,58),20,fill=(12,16,36)); d.text(((390-w)/2,20),title,font=f,fill=(245,235,210)); tiles.append(t)
    s=Image.new('RGB',(390*4+50,845+20),(14,16,28))
    for i,t in enumerate(tiles): s.paste(t,(10+i*400,10))
    return s
if __name__=='__main__':
    moon().save(SP+'m-moon.jpg',quality=90); jupiter().save(SP+'m-jupiter.jpg',quality=90); reuse().save(SP+'m-reuse.jpg',quality=88)
