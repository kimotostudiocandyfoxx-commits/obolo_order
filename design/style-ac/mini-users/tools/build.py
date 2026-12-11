import sys, os
from mini import *
from probe import pos, ST
OUT='/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/miniusers/'
# A layouts: (person, cx, feet_or_bottom, h, flip)
A={
 'moon':[('p7',450,1110,80,False),('p8',690,1140,95,True),('p2',250,1190,115,False),('p5',600,1260,150,True),('p1',130,1360,200,False),('p4',470,1420,230,True),('p6',230,1660,360,False),('p3',600,1680,330,True)],
 'saturn':[('p7',560,930,95,False),('p8',700,960,105,True),('p5',640,1160,175,True),('p2',470,1250,200,False),('p1',730,1330,170,True),('p4',350,1420,220,False),('p6',170,1670,350,False),('p3',590,1680,330,True)],
 'jupiter':[('p7',330,330,140,False),('p1',150,560,110,False),('p8',470,560,120,True),('p5',650,860,190,True),('p2',470,1030,150,False),('p4',120,1180,150,False),('p6',580,1440,280,True),('p3',230,1690,330,False)],
 'mercury':[('p7',230,860,85,False),('p8',700,870,80,True),('p5',90,1000,110,False),('p1',120,1160,170,False),('p2',320,1250,190,False),('p4',740,1370,170,True),('p6',190,1590,320,False),('p3',590,1650,300,True)],
 'uranus':[('p7',580,520,240,True),('p8',420,640,170,False),('p1',700,900,210,True),('p5',290,1010,220,False),('p2',580,960,160,True),('p4',130,1400,330,False),('p6',330,1660,450,False),('p3',660,1690,430,True)],
}
def objects(bg,n):
    if n in ST:
        for k,(x,y,h) in pos(n).items(): bg=put_obj(bg,n,k,x,y,h,RIM[n])
    return bg
def haze_of(h): return 0.28 if h<110 else 0.14 if h<180 else 0.05 if h<250 else 0
def minis(bg,n,people,integrate,kind=None):
    labs=[]
    for p,cx,feet,h,fl in sorted(people,key=lambda t:t[3]):
        im=Image.open(FIG+f'{kind+"/" if kind else ""}{PP[p]}__{KIND[n]}.png')
        if integrate: bg,_=place(bg,painterly(im) if not kind else im,cx,feet,h,haze=haze_of(h),rim=RIM[n],rim_k=0.8 if not kind else 0.5,shadow=KIND[n] in('saturnChibi','mercury'),flip=fl)
        else: bg=raw(bg,im,cx,feet,h,fl)
        labs.append((NAMES[p],cx,min(feet+4,H-60),COL[p]))
    return bg,labs
def build(n,mode):
    bg=objects(stage(n),n); labs=[]
    if mode=='A0': bg,labs=minis(bg,n,A[n],False)
    elif mode=='A': bg,labs=minis(bg,n,A[n],True)
    elif mode=='D': bg,labs=minis(bg,n,A[n],True,'ac')
    elif mode=='D2': bg,labs=minis(bg,n,A[n],True,'ac2')
    elif mode=='C':
        right=n in('saturn','jupiter'); bx=590 if right else 190
        ppl=[t for t in A[n] if t[0] not in('p3','p6','p4') and not ((t[1]>380 if right else t[1]<400) and t[2]>1050)]
        bg,labs=minis(bg,n,ppl,True)
        bg,_=place(bg,Image.open(PAL+f'{M["p6"]}.alpha.png'),bx,1840,960,rim=RIM[n],rim_k=0.75,flip=right)
        labs.append((NAMES['p6'],bx,1150,COL['p6']))
    return chrome(labels(bg,labs)).convert('RGB')
def B(n):
    im=Image.open(SHOT+f'phone-{n}-sample.png').convert('RGB'); return im.resize((W,H),Image.LANCZOS)
if __name__=='__main__':
    for n in (sys.argv[1:] or A):
        for m in ['A0','A','C']+[m for m,k in (('D','ac'),('D2','ac2')) if all(os.path.exists(FIG+f'{k}/{PP[p]}__{KIND[n]}.png') for p in PP)]:
            build(n,m).save(OUT+f'm-{n}-{m}.jpg',quality=88)
        print(n)
