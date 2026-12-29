from .seg import *
def paint(r,lab):
    lab[r['robe']]=ROBE; lab[r['trim']]=TRIM; lab[r['boot']]=BOOT
def dog():
    rgb=load('dog')
    r=robe_trim_boot(rgb,(88,150),0.035,1245,(500,1240,150,830),(620,800,400,600),k=17)
    lab=np.zeros(r['L'].shape,np.uint8); paint(r,lab)
    lab[keep_big(tint_mask(rgb,(0,40),0.12,(0,48),0.09,(100,560,200,860),Lmin=0.45),150)]=EAR
    lab[soft_blush(rgb,[(432,365),(432,658)],52,58)]=BLUSH
    return rgb,lab
def rabbit():
    rgb=load('rabbit')
    r=robe_trim_boot(rgb,(0,30),0.032,1245,(560,1240,150,830),(695,800,410,580),k=17,tl=(0,30),excl=[(688,497,38,38)],thick=9,lmin=0.5,ltint_c=0.02,rg=((0,30),0.04,8))
    lab=np.zeros(r['L'].shape,np.uint8); paint(r,lab)
    lab[keep_big(tint_mask(rgb,(0,35),0.05,(0,40),0.03,(80,420,200,860),Lmin=0.5,n=2),100)]=EAR
    lab[ell_tint(rgb,(0,35),0.03,(0,38),0.018,[(510,352),(510,640)],48,60)]=BLUSH
    return rgb,lab
BUILD={'dog':dog,'rabbit':rabbit}
def sheep():
    rgb=load('sheep')
    r=robe_trim_boot(rgb,(40,66),0.075,1290,(500,1200,150,830),(640,780,420,600),k=17,tl=(34,70),excl=[(608,502,34,34)],thick=9,lmin=0.5,loose_c=0.058,boot_x=(330,700),boot_hr=(35,95),boot_c=0.065,rg=((30,75),0.06,6))
    lab=np.zeros(r['L'].shape,np.uint8); paint(r,lab)
    lab[keep_big(tint_mask(rgb,(25,48),0.085,(20,50),0.075,(300,420,180,310),Lmin=0.5,n=2),100)]=EAR
    lab[keep_big(tint_mask(rgb,(25,48),0.085,(20,50),0.075,(290,420,700,820),Lmin=0.5,n=2),100)]=EAR
    lab[keep_big(tint_mask(rgb,(15,55),0.08,(10,58),0.06,(190,256,470,560),Lmin=0.6,n=2),60)]=FORE
    lab[ell_tint(rgb,(20,50),0.075,(15,52),0.06,[(405,358),(405,622)],42,42,Lmin=0.55,n=3)]=BLUSH
    return rgb,lab
BUILD['sheep']=sheep
def wolf():
    rgb=load('wolf'); L0,C0,h0,Y0,X0=base_masks(rgb); sh=L0.shape
    r=robe_trim_boot(rgb,(235,280),0.03,1270,(540,1250,150,830),(640,800,380,560),k=17,tl=(230,285),excl=[(655,476,34,34)],excl_trim=[(935,266,62,46),(942,700,62,46),(555,492,48,62),(805,480,34,42)],thick=9,lmin=0.3,loose_c=0.02,exbox=[(940,1400,745,960)],boot_hr=(235,280),boot_c=0.03,cand_all=True)
    lab=np.zeros(sh,np.uint8); paint(r,lab)
    for bx in [(110,300,290,380),(110,290,600,710)]:
        lab[keep_big(opening(tint_mask(rgb,(35,70),0.045,(30,75),0.035,bx,Lmin=0.5,n=1),1),150)]=EAR
    for c in [(484,348),(480,640)]:
        z=ell(sh,c[0],c[1],32,38)&(L0<0.88)&(L0>0.5)
        lab[keep_big(dil(z,1),60)]=CHEEK
    moon=box(sh,262,335,468,538)&(L0>0.86)
    lab[keep_big(dil(moon,1),150)]=FORE
    return rgb,lab
BUILD['wolf']=wolf
def deer():
    rgb=load('deer'); L0,C0,h0,Y0,X0=base_masks(rgb); sh=L0.shape
    r=robe_trim_boot(rgb,(160,205),0.06,1265,(540,1250,150,830),(640,800,390,590),k=17,tl=(145,215),excl=[(660,508,34,34)],excl_trim=[(950,290,55,45),(950,722,55,40),(565,498,40,55),(810,512,30,36)],thick=9,lmin=0.5,loose_c=0.03,boot_hr=(150,205),boot_c=0.05,cand_all=True,cand_not=lambda h,C,L: hwin(h,28,78)&(C>0.07),rg=((150,215),0.025,8))
    lab=np.zeros(sh,np.uint8); paint(r,lab)
    mint=lambda bx,Lmin=0.75,n=2,cm=0.028,lc=0.02: tint_mask(rgb,(100,140),cm,(95,145),lc,bx,Lmin=Lmin,n=n)
    for bx in [(130,340,190,340),(120,330,680,850)]:
        lab[keep_big(mint(bx,0.7),400)]=EAR
    lab[ell_tint(rgb,(100,140),0.028,(95,145),0.02,[(465,362),(465,660)],55,55,Lmin=0.7,n=4,minpx=300)]=BLUSH
    sp=mint((215,370,400,640),0.8,1); lab[keep_big(sp,20)&(lab==0)]=FORE
    for bx in [(380,470,280,350),(380,470,680,750)]:
        lab[keep_big(mint(bx,0.8,1),15)&(lab==0)]=CHEEK
    return rgb,lab
BUILD['deer']=deer
def hamster():
    rgb=load('hamster'); L0,C0,h0,Y0,X0=base_masks(rgb); sh=L0.shape
    r=robe_trim_boot(rgb,(82,112),0.07,1260,(540,1250,150,830),(660,800,400,600),k=17,tl=(70,120),excl=[(668,505,36,36)],thick=9,lmin=0.5,loose_c=0.04,boot_hr=(75,112),boot_c=0.06,rg=((78,118),0.05,8))
    lab=np.zeros(sh,np.uint8); paint(r,lab)
    # paws: a few robe-yellow specks on the fur (tiny) are not robe
    for c in [(940,262,70,60),(945,728,70,60)]:
        lab[ell(sh,*c)&(lab==1)]=0
    # ear insides: pale pink / pale yellow oval, brighter and less saturated than the golden fur rim
    for c in [(268,272,112,80),(262,748,112,82)]:
        z=ell(sh,*c)&(L0>0.87)&(L0<0.975)&(C0>0.03)
        z=keep_big(closing(opening(z,2),5),1500)
        lab[fill_small_holes(z,800)]=EAR
    # blush: soft golden discs on the cream muzzle (darker / more saturated than the cream)
    for c in [(497,363,36,40),(497,641,36,40)]:
        z=ell(sh,*c)&(L0>0.8)&(C0>0.045)&(h0>55)&(h0<95)
        z=keep_big(closing(opening(z,1),3),300)
        lab[fill_small_holes(z,300)]=BLUSH
    return rgb,lab
BUILD['hamster']=hamster
def koala():
    rgb=load('koala'); L0,C0,h0,Y0,X0=base_masks(rgb); sh=L0.shape
    r=robe_trim_boot(rgb,(228,262),0.04,1265,(588,1250,150,830),(700,800,420,590),k=17,tl=(215,275),excl=[(688,505,36,36)],excl_trim=[(965,262,60,48),(965,752,60,48),(595,505,58,72),(810,505,30,36)],thick=9,lmin=0.5,loose_c=0.025,boot_hr=(225,265),boot_c=0.035,rg=((215,275),0.02,8),cand_all=True,cand_not=lambda h,C,L: hwin(h,20,90)&(C>0.05))
    lab=np.zeros(sh,np.uint8); paint(r,lab)
    for bx in [(100,470,90,420),(100,470,610,950)]:
        lab[keep_big(tint_mask(rgb,(330,40),0.03,(320,50),0.02,bx,Lmin=0.7,n=4),400)]=EAR
    lab[ell_tint(rgb,(340,40),0.04,(330,45),0.025,[(502,368),(505,660)],48,52,Lmin=0.7,n=3,minpx=200)]=BLUSH
    return rgb,lab
BUILD['koala']=koala
def cat():
    rgb=load('cat'); L0,C0,h0,Y0,X0=base_masks(rgb); sh=L0.shape
    r=robe_trim_boot(rgb,(268,312),0.06,1265,(560,1250,150,830),(700,800,420,590),k=17,tl=(250,330),excl=[(688,500,36,36),(668,550,26,28)],excl_trim=[(985,258,52,46),(985,760,52,44),(595,505,58,72),(810,505,30,36),(1120,870,175,110),(1255,800,70,100),(585,640,40,60)],thick=9,lmin=0.5,loose_c=0.03,exbox=[(930,1300,815,960)],boot_hr=(262,325),boot_c=0.035,rg=((250,320),0.02,8),cand_all=True,cand_not=lambda h,C,L: hwin(h,10,90)&(C>0.07))
    lab=np.zeros(sh,np.uint8); paint(r,lab)
    for bx in [(100,330,240,380),(100,330,640,790)]:
        lab[keep_big(tint_mask(rgb,(300,350),0.05,(290,355),0.035,bx,Lmin=0.7,n=3),300)]=EAR
    lab[ell_tint(rgb,(310,350),0.05,(300,355),0.035,[(495,365),(495,632)],44,50,Lmin=0.75,n=3,minpx=200)]=BLUSH
    stripe=lambda bx,m: tint_mask(rgb,(255,335),0.02,(250,340),0.016,bx,Lmin=0.55,Lmax=0.93,n=1)
    lab[(keep_big(stripe((190,330,380,640),0),40))&(lab==0)]=FORE
    for bx in [(340,490,270,380),(340,490,640,760)]:
        lab[(keep_big(stripe(bx,0),25))&(lab==0)]=CHEEK
    tl_=tint_mask(rgb,(320,358),0.016,(315,359),0.013,(945,1300,812,960),Lmin=0.6,Lmax=0.92,n=1)
    lab[keep_big(tl_,60)&(lab==0)]=TAIL
    return rgb,lab
BUILD['cat']=cat
def fox():  # story character (not one of the 8): g14-fox, blue robe / ears / marks on white fur
    rgb=load('fox'); L0,C0,h0,Y0,X0=base_masks(rgb); sh=L0.shape
    r=robe_trim_boot(rgb,(255,290),0.05,1272,(560,1260,200,830),(640,800,400,580),k=17,tl=(250,295),excl=[(660,508,34,34)],excl_trim=[(935,240,62,46),(942,770,62,46)],thick=9,lmin=0.3,loose_c=0.03,boot_hr=(255,295),boot_c=0.04,rg=((255,290),0.05,6))
    lab=np.zeros(sh,np.uint8); paint(r,lab)
    for bx in [(70,330,255,470),(70,330,555,780)]:
        lab[keep_big(opening(tint_mask(rgb,(255,290),0.05,(250,295),0.035,bx,Lmin=0.5,n=2),1),300)]=EAR
    lab[keep_big(tint_mask(rgb,(255,290),0.05,(250,295),0.035,(280,380,450,560),Lmin=0.5,n=2),60)&(lab==0)]=FORE
    for bx in [(465,550,320,400),(465,550,630,710)]:
        lab[keep_big(tint_mask(rgb,(255,290),0.04,(250,295),0.03,bx,Lmin=0.5,n=2),60)&(lab==0)]=CHEEK
    for bx in [(560,1090,110,330),(560,1090,700,910)]:   # the painted fan of tails (only the 2D art has it; the 3D model has one tail)
        lab[keep_big(tint_mask(rgb,(255,290),0.04,(250,295),0.03,bx,Lmin=0.5,n=2),200)&(lab==0)]=TAIL
    lab[(lab==ROBE)&(Y0<1000)&((X0<240)|(X0>785))]=TAIL   # robe leaks into the painted tails beside the shoulders
    return rgb,lab
BUILD['fox']=fox
BUILD_ORDER=['dog','cat','rabbit','sheep','wolf','deer','hamster','koala']
