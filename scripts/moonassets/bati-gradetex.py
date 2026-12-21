# Colour-grade the Tripo texture of the Moon Bati toward the planet Batis (jupiter v5 / mercury slime): lighter, a bit less saturated, same pink family; the dark mottled back is pulled to the body pink; eyes and mouth stay.
#   python3 bati-gradetex.py <strength 0..1> <in.jpg> <out.jpg>
import numpy as np, sys
from PIL import Image
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); bg = __import__('bati-grade'); grade = bg.grade
im=Image.open(sys.argv[2]).convert('RGB').resize((1024,1024),Image.LANCZOS)
a=np.array(im); g=grade(a,dh=-4,ds=0.86,dl=0.2).astype(np.float32)/255
# darker mottled areas (the flat back) are pulled toward the light body pink; eyes, mouth (very dark) keep
mx=g.max(2);mn=g.min(2);l=(mx+mn)/2
sm=lambda x,e0,e1: np.clip((x-e0)/(e1-e0),0,1)**2*(3-2*np.clip((x-e0)/(e1-e0),0,1))
w=sm(l,0.26,0.40)*(1-sm(l,0.60,0.76))*float(sys.argv[1] if len(sys.argv)>1 else 0.6)
target=np.array([0.97,0.78,0.77],dtype=np.float32)   # the planet Batis' body pink
mod=np.clip((l/0.5)**0.7,0.94,1.05)[...,None]
out=g*(1-w[...,None])+np.clip(target[None,None,:]*mod,0,1)*w[...,None]
Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8)).save(sys.argv[3],quality=88)
Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8)).resize((512,512)).save(sys.argv[3] + '.s.png')
