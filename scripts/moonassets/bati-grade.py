# Gentle colour grade of the Bati toward the planet Batis' palette (hue ~355, a bit lighter, a bit less saturated). Dark pixels (eyes, mouth, outline) and white background are kept.
import sys, numpy as np
from PIL import Image
def grade(rgb, dh=-4.0, ds=0.86, dl=0.2):
    a = rgb.astype(np.float32)/255
    mx = a.max(2); mn = a.min(2); l=(mx+mn)/2; d=mx-mn
    s = np.where(d==0,0,d/(1-np.abs(2*l-1)+1e-6))
    r,g,b=a[...,0],a[...,1],a[...,2]
    h = np.where(mx==r,((g-b)/(d+1e-6))%6, np.where(mx==g,(b-r)/(d+1e-6)+2,(r-g)/(d+1e-6)+4))*60
    sm=lambda x,e0,e1: np.clip((x-e0)/(e1-e0),0,1)**2*(3-2*np.clip((x-e0)/(e1-e0),0,1))
    w = sm(l,0.28,0.5)*(1-sm(l,0.93,0.985))*sm(s,0.05,0.2)
    h2=(h+dh*w)%360; s2=np.clip(s*(1-(1-ds)*w),0,1); l2=np.clip(l+dl*w*(1-l),0,1)  # lift scaled by headroom
    c=(1-np.abs(2*l2-1))*s2; x=c*(1-np.abs((h2/60)%2-1)); m=l2-c/2
    z=np.zeros_like(c); hi=(h2//60).astype(int)%6
    R=np.choose(hi,[c,x,z,z,x,c]);G=np.choose(hi,[x,c,c,x,z,z]);B=np.choose(hi,[z,z,x,c,c,x])
    out=np.stack([R+m,G+m,B+m],-1)
    return (np.clip(out,0,1)*255+0.5).astype(np.uint8)
if __name__=='__main__':
    im=np.array(Image.open(sys.argv[1]).convert('RGB')); Image.fromarray(grade(im)).save(sys.argv[2],quality=95)
