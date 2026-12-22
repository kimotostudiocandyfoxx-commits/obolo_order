"""reference mock-ups for round 2: Moon with a stitched-quilt look (M-A subtle, M-B whole disc) and Uranus with a pale sakura-pink ring.  usage: python3 planet-disc-round2-refs.py <planet-discs dir>"""
import sys,numpy as np
from PIL import Image,ImageDraw
D=sys.argv[1]
def flat(rgba,path,bg=(255,255,255)):
    im=Image.fromarray((np.clip(rgba,0,1)*255).round().astype(np.uint8),'RGBA').resize((768,768),Image.LANCZOS);b=Image.new('RGB',(768,768),bg);b.paste(im,(0,0),im);b.save(path,quality=90)
def hexc(h):h=h.lstrip('#');return np.array([int(h[i:i+2],16) for i in (0,2,4)])/255
moon=np.asarray(Image.open(f'{D}/clean/moon.png').convert('RGBA')).astype(float)/255;H=moon.shape[0]
yy,xx=np.mgrid[0:H,0:H];cx=cy=H/2;R=H*0.42;nx=(xx-cx)/R;ny=(yy-cy)/R;r2=nx**2+ny**2;inside=r2<1;nz=np.sqrt(np.clip(1-r2,0,1))
lon=np.arctan2(nx,nz);lat=np.arcsin(np.clip(-ny,-1,1))
def quilt(strength,cells_mask=None):
    a=moon.copy();u=(lon/np.pi*4.5)+0.5;v=(lat/np.pi*3.4)+0.5   # about 9 x 7 cells over the visible hemisphere
    fu=u-np.floor(u)-0.5;fv=v-np.floor(v)-0.5
    # rounded square distance
    k=0.34;q=np.maximum(np.abs(fu),np.abs(fv));rd=np.hypot(np.maximum(np.abs(fu)-(0.5-k),0),np.maximum(np.abs(fv)-(0.5-k),0))
    cell=np.clip((k-rd)/0.05+0.5,0,1)*(q<0.5)                       # inside the rounded cell
    stitch=((np.abs(rd-(k-0.07))<0.012)&(np.floor((fu+fv)*18)%2==0)&(rd>0)).astype(float)
    cm=np.ones((H,H)) if cells_mask is None else cells_mask
    cream=hexc('#F6EBD4');lav=hexc('#C9B6E4');stitchc=hexc('#B7A0D6')
    out=a[...,:3].copy();w=(cell*cm*strength*inside)[...,None]
    out=out*(1-w)+cream*w
    gap=((1-cell)*cm*strength*inside*0.35)[...,None];out=out*(1-gap)+lav*gap
    sw=(stitch*cm*inside*min(1,strength*1.2))[...,None];out=out*(1-sw)+stitchc*sw
    return np.dstack([out,a[...,3]])
# M-A: three or four soft cells like craters + a few stitches, the rest of the disc untouched
spots=[(-0.35,0.25,0.30),(0.40,-0.10,0.26),(-0.05,-0.50,0.22),(0.25,0.55,0.20)]
m=np.zeros((H,H))
for sx,sy,sr in spots:m=np.maximum(m,np.clip(1-np.hypot(nx-sx,ny-sy)/sr,0,1)**0.35)
flat(quilt(0.75,m),f'{D}/refs/r2-moon-MA.webp'.replace('.webp','.png'))
flat(quilt(0.5,None),f'{D}/refs/r2-moon-MB.webp'.replace('.webp','.png'))
# Uranus + pale pink ring: the ring is the low-chroma, light, off-body part
u=np.asarray(Image.open(f'{D}/patterns/uranus-P1.png').convert('RGBA')).astype(float)/255
mx=u[...,:3].max(-1);mn=u[...,:3].min(-1);chroma=mx-mn
ring=(u[...,3]>0.5)&(chroma<0.10)&(mn>0.6)
pink=hexc('#F9CBDB');o=u[...,:3].copy();o[ring]=o[ring]*0.35+pink*0.65
flat(np.dstack([o,u[...,3]]),f'{D}/refs/r2-uranus-pink.png')
print('ok',int(ring.sum()))
