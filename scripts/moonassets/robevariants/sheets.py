"""Member-colour ROBE variants R1..R5 (design/spec/moon-core/member-color/robe-variants): segmentation masks of the 2D chibi robe (coat / trim / gem / tassels / cords) + OKLab recolour recipes + contact sheets. Run: python3 -I scripts/moonassets/robevariants/sheets.py (numpy + Pillow). rv.py = masks (rv.py run directly writes a mask montage), rvar.py = recipes, sheets.py = the sheets."""
import os
import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from rvar import *
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../design/spec/moon-core/member-color/robe-variants/'); os.makedirs(OUT,exist_ok=True)
NAVY=(32,41,96); CREAM=(255,241,207); LAV=(214,204,232)
ids=list(HEX); V=['R1','R2','R3','R4','R5']
def paste(sh,t,x,y,bg=None):
    if bg is not None: sh.paste(Image.new('RGB',(t.width,t.height),bg),(x,y))
    sh.paste(t,(x,y),t)
# a
sh=Image.new('RGB',(340*6,510*3),LAV); d=ImageDraw.Draw(sh)
for r,f in enumerate(['e01','e05','e04']):
    for c,v in enumerate(['orig']+V):
        paste(sh,render(f,'sakura',v,(340,510)),c*340,r*510); d.text((c*340+6,r*510+6),f+' '+v,fill=(40,30,60))
sh.save(OUT+'a-sakura-original-vs-R1-R5.png',optimize=True)
# b
for v in V:
    fw,fh=170,255
    sh=Image.new('RGB',(fw*9,fh*4),LAV); d=ImageDraw.Draw(sh)
    for r,(f,bg) in enumerate([('e01',CREAM),('e10',CREAM),('e01',NAVY),('e10',NAVY)]):
        for c,cid in enumerate(['orig']+ids):
            paste(sh,render(f,cid,'orig' if cid=='orig' else v,(fw,fh)),c*fw,r*fh,bg)
            if r==0: d.text((c*fw+4,4),'original' if cid=='orig' else cid,fill=(40,30,60))
    sh.save(OUT+f'b-{v}-8colours.png',optimize=True)
# c
trios=[[('e01','sakura'),('e04','mint'),('e10','ruri')],[('e05','tamago'),('e03','coral'),('e12','fuji')],[('e02','wakaba'),('d03','sky'),('e07','sakura')]]
for t,trio in enumerate(trios):
    sh=Image.new('RGB',(1000*1,420*3),NAVY); d=ImageDraw.Draw(sh)
    for r,v in enumerate(['R1','R2','R4']):
        top=Image.new('RGB',(1000,420),NAVY)
        for y in range(420): ImageDraw.Draw(top).line((0,y,1000,y),fill=tuple(int(NAVY[i]+(LAV[i]-NAVY[i])*max(0,(y-190)/230)) for i in range(3)))
        sh.paste(top,(0,r*420)); 
        for k,(f,cid) in enumerate(trio):
            tt=render(f,cid,v,(250,375)); sh.paste(tt,(120+k*270,r*420+40),tt)
        d.text((8,r*420+6),v+'  '+' / '.join(c for _,c in trio),fill=(255,255,255))
    sh.save(OUT+f'c-friends-{t+1}.png',optimize=True)
print('done')
