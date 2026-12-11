from homes import *
TITLE={'moon':'月の神殿','saturn':'土星','jupiter':'木星','mercury':'水星','mars':'火星','venus':'金星','uranus':'天王星','pluto':'冥王星','neptune':'海王星'}
MAGIC={'moon':'crystal','saturn':'kororin','jupiter':'art','mercury':'ship','mars':'movie','venus':'radio','uranus':'balloon','pluto':'book','neptune':'bubble'}
RIM={'moon':(200,215,255),'saturn':(255,215,235),'jupiter':(255,214,150),'mercury':(255,245,215),'mars':(255,150,180),'venus':(255,220,160),'uranus':(255,236,210),'pluto':(210,225,255),'neptune':(150,230,255)}
# fly: (k,cx,feet,h,flip)  floor: far, mid, near  (k,cx,feet,h,flip)
CFG={
 'moon':dict(D=('p5',lambda bg,k:D_stained(bg,k,(140,170,265,560)),(205,570)),
   fly=[('p1',600,620,250,True),('p8',400,800,150,False)],
   floor=[('p3',420,1190,150,True),('p7',560,1340,320,True),('p6',190,1840,960,False)]),
 'saturn':dict(D=('p1',lambda bg,k:D_label(bg,k,600,293,70),(600,410)),
   fly=[('p4',190,470,240,False),('p2',420,700,150,True)],
   floor=[('p8',520,960,170,True),('p5',290,1160,330,False),('p3',590,1840,960,True)]),
 'jupiter':dict(D=('p5',lambda bg,k:constellation(bg,k,420,190,300,(200,220,255)),(420,500)),
   fly=[('p2',640,800,210,True),('p1',330,700,140,False)],
   floor=[('p4',560,1380,150,True),('p3',300,1510,330,False),('p6',600,1860,980,True)]),
 'mercury':dict(D=('p7',lambda bg,k:D_mirage(bg,k,600,1000,170),(600,1180)),
   fly=[('p8',220,360,230,False),('p1',560,560,150,True)],
   floor=[('p2',280,1060,150,False),('p4',520,1270,320,True),('p3',190,1840,960,False)]),
 'mars':dict(D=('p6',lambda bg,k:D_screen(bg,k,[(233,373),(693,253),(707,742),(240,700)]),(470,760)),
   fly=[('p2',140,620,220,False),('p8',620,1020,140,True)],
   floor=[('p3',330,1160,160,False),('p1',560,1340,320,True),('p4',190,1840,960,False)]),
 'venus':dict(D=('p1',lambda bg,k:D_light(bg,k,250,200,560),(250,770)),
   fly=[('p8',560,420,190,True),('p2',650,1030,140,True)],
   floor=[('p7',440,1340,130,False),('p5',630,1420,300,True),('p3',190,1860,960,False)]),
 'uranus':dict(D=('p2',lambda bg,k:D_emblem(bg,k,287,340,104),(287,460)),
   fly=[('p1',620,760,200,True),('p5',470,600,130,False)],
   floor=[('p8',450,1160,140,False),('p4',560,1330,320,True),('p6',190,1840,960,False)]),
 'pluto':dict(D=('p3',lambda bg,k:D_page(bg,k,(345,270,600,530)),(470,560)),
   fly=[('p1',150,760,190,False),('p4',660,720,150,True)],
   floor=[('p2',480,1200,150,True),('p8',250,1350,320,False),('p7',600,1850,960,True)]),
 'neptune':dict(D=('p4',lambda bg,k:D_bubble(bg,k,460,373,240),(460,630)),
   fly=[('p5',150,720,200,False),('p1',650,820,150,True)],
   floor=[('p8',260,1290,150,False),('p2',620,1390,300,True),('p6',190,1850,960,False)]),
}
def build(n):
    c=CFG[n]; bg=stg(n); rim=RIM[n]; kind=MAGIC[n]; labs=[]
    k,fn,(lx,ly)=c['D']; bg=fn(bg,k); labs.append((NAMES[k],lx,ly,COL[k]))
    for kk,cx,feet,h,fl in sorted(c['fly'],key=lambda t:t[3]):
        bg=put(bg,F(kk,'fly'),cx,feet,h,kind,rim,flip=fl,haze=.25 if h<180 else .08,shadow=False); labs.append((NAMES[kk],cx,feet,COL[kk]))
    for i,(kk,cx,feet,h,fl) in enumerate(c['floor']):
        hz=[.3,.12,0][i]; bg=put(bg,F(kk),cx,feet,h,kind,rim,flip=fl,haze=hz,blur=[.4,0,0][i])
        labs.append((NAMES[kk],cx,feet+4 if i<2 else 1150,COL[kk]))
    return ui(labels(bg,labs),TITLE[n]).convert('RGB')
if __name__=='__main__':
    import sys
    for n in (sys.argv[1:] or CFG):
        build(n).save(OUT+f'm-{n}.jpg',quality=90); print(n)
