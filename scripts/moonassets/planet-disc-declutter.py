"""remove the orbit line that runs across a round planet's body, and optionally a tiny moon that overlaps its outline (the outline is rebuilt from another angle).
usage: python3 planet-disc-declutter.py <in.png> <out.png> [--moon=x,y,r]   (the PNG is the matte output with the circle already stripped)"""
import sys,numpy as np
from PIL import Image,ImageFilter
src,out=sys.argv[1:3];moon=None
for a in sys.argv[3:]:
    if a.startswith('--moon='): moon=[float(v) for v in a[7:].split(',')]
im=Image.open(src).convert('RGBA');a=np.asarray(im).astype(float)/255;H,W=a.shape[:2];al=a[...,3]
ys,xs=np.where(al>0.5);cx=(xs.min()+xs.max())/2;cy=(ys.min()+ys.max())/2;R=((xs.max()-xs.min())+(ys.max()-ys.min()))/4
yy,xx=np.mgrid[0:H,0:W];rr=np.hypot(xx-cx,yy-cy)
rgb=a[...,:3].copy();alo=al.copy()
if moon:
    mx,my,mr=moon;th0=np.arctan2(my-cy,mx-cx);msk=np.hypot(xx-mx,yy-my)<mr
    ring=((rr>R-0.075*R)&(rr<R+4)&(np.abs(((np.arctan2(yy-cy,xx-cx)-th0+np.pi)%(2*np.pi))-np.pi)<mr/R*1.5))|(msk&(rr>R-0.075*R))
    th=np.arctan2(yy-cy,xx-cx)
    d=-0.30 if th0<0.6 else 0.30
    sx=(cx+rr*np.cos(th+d)).round().astype(int).clip(0,W-1);sy=(cy+rr*np.sin(th+d)).round().astype(int).clip(0,H-1)
    rgb[ring]=a[...,:3][sy,sx][ring];alo[ring]=al[sy,sx][ring]
    inner=msk&(rr<=R-0.075*R)
    for k in (-130,130,-190,190):
        sxx=(xx+k).clip(0,W-1);ok=inner&(np.hypot(sxx-mx,yy-my)>mr+6)&(np.hypot(sxx-cx,yy-cy)<R-0.1*R)
        rgb[ok]=a[...,:3][yy,sxx][ok];inner=inner&~ok
# the orbit line across the body: pixels clearly darker than their neighbourhood, replaced by the same row a little to the side (the bands run horizontally)
g=Image.fromarray((rgb*255).round().astype(np.uint8),'RGB');med=np.asarray(g.filter(ImageFilter.MedianFilter(15))).astype(float)/255
Lum=lambda c:c@np.array([.3,.59,.11])
line=(Lum(med)-Lum(rgb)>0.09)&(rr<R-0.075*R)&(yy>cy+0.40*R)
line=np.asarray(Image.fromarray((line*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)))>0
done=~line
base=rgb.copy()
for k in (-60,60,-110,110,-170,170):
    sxx=(xx+k).clip(0,W-1);ok=line&~done&(~line[yy,sxx])&(np.hypot(sxx-cx,yy-cy)<R-0.09*R)
    base[ok]=rgb[yy,sxx][ok];done=done|ok
rest=line&~done;base[rest]=med[rest]
rgb=base
Image.fromarray((np.dstack([rgb,alo])*255).round().astype(np.uint8),'RGBA').save(out)
print('circle',round(cx),round(cy),round(R),'line px',int(line.sum()))
