import os
import numpy as np
def s2l(c): c=c/255.0; return np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)
def oklab(rgb):
    r,g,b=[s2l(rgb[...,i].astype(float)) for i in range(3)]
    l=np.cbrt(0.4122214708*r+0.5363325363*g+0.0514459929*b)
    m=np.cbrt(0.2119034982*r+0.6806995451*g+0.1073969566*b)
    s=np.cbrt(0.0883024619*r+0.2817188376*g+0.6299787005*b)
    return np.stack([0.2104542553*l+0.7936177850*m-0.0040720468*s,1.9779984951*l-2.4285922050*m+0.4505937099*s,0.0259040371*l+0.7827717662*m-0.8086757660*s],-1)
def lch(rgb):
    lab=oklab(rgb); return lab[...,0],np.hypot(lab[...,1],lab[...,2]),np.degrees(np.arctan2(lab[...,2],lab[...,1]))%360
