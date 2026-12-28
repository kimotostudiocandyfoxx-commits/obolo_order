import numpy as np
from PIL import Image, ImageFilter
import os
ROOT=os.environ.get('REPO_ROOT',os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..')))
SOURCES={'fox':'design/concepts/animal-robe/final-set12/g14-fox.webp','dog':'design/concepts/animal-robe/final-set12/g12-dog3.webp','cat':'design/concepts/animal-robe/final-set12/g12-cat.webp','rabbit':'design/concepts/animal-robe/final-set9/f9-rabbit.webp','sheep':'design/concepts/animal-robe/final-set12/g12-sheep.webp','wolf':'design/concepts/animal-robe/final-set9/f9-wolf-R.webp','deer':'design/concepts/animal-robe/final-set12/g12-deer.webp','hamster':'design/concepts/animal-robe/final-set12/g15-hamster-H1.webp','koala':'design/concepts/animal-robe/final-set12/g12-koala.webp'}
def lin(c):
    c=c/255.0
    return np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)
def oklab(rgb):
    R,G,B=[lin(rgb[...,i].astype(np.float64)) for i in range(3)]
    l=np.cbrt(0.4122214708*R+0.5363325363*G+0.0514459929*B)
    m=np.cbrt(0.2119034982*R+0.6806995451*G+0.1073969566*B)
    s=np.cbrt(0.0883024619*R+0.2817188376*G+0.6299787005*B)
    L=0.2104542553*l+0.793617785*m-0.0040720468*s
    a=1.9779984951*l-2.428592205*m+0.4505937099*s
    b=0.0259040371*l+0.7827717662*m-0.808675766*s
    return L,a,b
def lch(rgb):
    L,a,b=oklab(rgb); return L,np.hypot(a,b),(np.degrees(np.arctan2(b,a))+360)%360
def load(n): return np.array(Image.open(os.path.join(ROOT,SOURCES[n])).convert('RGB'))
def morph(m,op,r):
    im=Image.fromarray((m*255).astype(np.uint8))
    f=ImageFilter.MaxFilter if op=='d' else ImageFilter.MinFilter
    k=2*r+1
    return np.array(f and im.filter(f(k)))>127
def opening(m,r): return morph(morph(m,'e',r),'d',r)
def closing(m,r): return morph(morph(m,'d',r),'e',r)
def cc(m):
    # connected components (4-neigh) via iterative labeling using PIL? implement union-find on runs
    H,W=m.shape; lab=np.zeros((H,W),np.int32); n=0
    import sys
    from collections import deque
    ys,xs=np.nonzero(m)
    for y,x in zip(ys,xs):
        if lab[y,x]: continue
        n+=1; q=deque([(y,x)]); lab[y,x]=n
        while q:
            cy,cx=q.popleft()
            for dy,dx in((1,0),(-1,0),(0,1),(0,-1)):
                ny,nx=cy+dy,cx+dx
                if 0<=ny<H and 0<=nx<W and m[ny,nx] and not lab[ny,nx]:
                    lab[ny,nx]=n; q.append((ny,nx))
    return lab,n
def save_overlay(name,rgb,lab,cols,path,crop=None):
    out=rgb.astype(np.float64).copy()
    for k,c in cols.items():
        m=lab==k
        out[m]=out[m]*0.35+np.array(c)*0.65
    im=Image.fromarray(out.astype(np.uint8))
    if crop: im=im.crop(crop)
    im.save(path)
