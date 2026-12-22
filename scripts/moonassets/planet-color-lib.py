"""colour maths for the planet disc analysis: sRGB <-> OKLab, CIEDE2000, colour-vision-deficiency simulation (Machado 2009, severity 1.0)."""
import numpy as np
def hex2rgb(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16) for i in (0,2,4)])/255.0
def rgb2hex(c): c=np.clip(np.round(np.asarray(c)*255),0,255).astype(int); return '#%02X%02X%02X'%tuple(c)
def lin(c): c=np.asarray(c,float); return np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)
def delin(c): c=np.asarray(c,float); return np.where(c<=0.0031308,c*12.92,1.055*np.clip(c,0,None)**(1/2.4)-0.055)
def rgb2oklab(c):
    r,g,b=np.moveaxis(lin(c),-1,0)
    l=np.cbrt(0.4122214708*r+0.5363325363*g+0.0514459929*b); m=np.cbrt(0.2119034982*r+0.6806995451*g+0.1073969566*b); s=np.cbrt(0.0883024619*r+0.2817188376*g+0.6299787005*b)
    return np.stack([0.2104542553*l+0.7936177850*m-0.0040720468*s,1.9779984951*l-2.4285922050*m+0.4505937099*s,0.0259040371*l+0.7827717662*m-0.8086757660*s],-1)
def oklab2rgb(L):
    L_,a,b=np.moveaxis(np.asarray(L,float),-1,0)
    l=(L_+0.3963377774*a+0.2158037573*b)**3; m=(L_-0.1055613458*a-0.0638541728*b)**3; s=(L_-0.0894841775*a-1.2914855480*b)**3
    return delin(np.stack([4.0767416621*l-3.3077115913*m+0.2309699292*s,-1.2684380046*l+2.6097574011*m-0.3413193965*s,-0.0041960863*l-0.7034186147*m+1.7076147010*s],-1))
def oklch(c): L=rgb2oklab(c); return L[...,0],np.hypot(L[...,1],L[...,2]),np.degrees(np.arctan2(L[...,2],L[...,1]))%360
def rgb2xyz(c):
    M=np.array([[0.4124564,0.3575761,0.1804375],[0.2126729,0.7151522,0.0721750],[0.0193339,0.1191920,0.9503041]]); return lin(c)@M.T
def rgb2lab(c):
    xyz=rgb2xyz(c)/np.array([0.95047,1,1.08883]); f=np.where(xyz>216/24389,np.cbrt(xyz),(24389/27*xyz+16)/116)
    return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
def de2000(c1,c2):
    L1,a1,b1=rgb2lab(c1); L2,a2,b2=rgb2lab(c2)
    C1=np.hypot(a1,b1);C2=np.hypot(a2,b2);Cb=(C1+C2)/2;G=0.5*(1-np.sqrt(Cb**7/(Cb**7+25**7)))
    a1p=(1+G)*a1;a2p=(1+G)*a2;C1p=np.hypot(a1p,b1);C2p=np.hypot(a2p,b2)
    h1=np.degrees(np.arctan2(b1,a1p))%360;h2=np.degrees(np.arctan2(b2,a2p))%360
    dL=L2-L1;dC=C2-C1p
    dh=h2-h1;dh=np.where(dh>180,dh-360,np.where(dh<-180,dh+360,dh));dh=np.where(C1p*C2p==0,0,dh)
    dH=2*np.sqrt(C1p*C2p)*np.sin(np.radians(dh/2))
    Lb=(L1+L2)/2;Cb=(C1p+C2p)/2
    hs=h1+h2;hb=np.where(np.abs(h1-h2)<=180,hs/2,np.where(hs<360,(hs+360)/2,(hs-360)/2));hb=np.where(C1p*C2p==0,hs,hb)
    T=1-0.17*np.cos(np.radians(hb-30))+0.24*np.cos(np.radians(2*hb))+0.32*np.cos(np.radians(3*hb+6))-0.20*np.cos(np.radians(4*hb-63))
    dth=30*np.exp(-((hb-275)/25)**2);Rc=2*np.sqrt(Cb**7/(Cb**7+25**7))
    Sl=1+0.015*(Lb-50)**2/np.sqrt(20+(Lb-50)**2);Sc=1+0.045*Cb;Sh=1+0.015*Cb*T;Rt=-np.sin(np.radians(2*dth))*Rc
    return np.sqrt((dL/Sl)**2+(dC/Sc)**2+(dH/Sh)**2+Rt*(dC/Sc)*(dH/Sh))
CVD={'protan':np.array([[0.152286,1.052583,-0.204868],[0.114503,0.786281,0.099216],[-0.003882,-0.048116,1.051998]]),
 'deutan':np.array([[0.367322,0.860646,-0.227968],[0.280085,0.672501,0.047413],[-0.011820,0.042940,0.968881]]),
 'tritan':np.array([[1.255528,-0.076749,-0.178779],[-0.078411,0.930809,0.147602],[0.004733,0.691367,0.303900]])}
def sim(c,kind):
    if kind=='normal': return np.asarray(c,float)
    return delin(np.clip(lin(c)@CVD[kind].T,0,1))
def okd(c1,c2): return np.linalg.norm(rgb2oklab(c1)-rgb2oklab(c2),axis=-1)*100
