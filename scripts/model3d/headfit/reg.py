import json,sys,cv2,numpy as np
from PIL import Image
pid=sys.argv[1]; ortho=sys.argv[2]; meta=json.loads(sys.argv[3])
S=json.load(open('apps/web/public/lab/member3d-head/states.json'))[pid]
F='apps/web/public/rig/member-43d/faces'
at=np.array(Image.open(f'{F}/{pid}-front-states.webp').convert('RGBA'))
R=np.array(Image.open(ortho).convert('RGBA')); a=R[:,:,3]/255.0
rgb=(R[:,:,:3]*a[:,:,None]+np.array([128,128,128])*(1-a[:,:,None])).astype(np.uint8)
rg=cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY)
b=meta['bounds']; W,H=meta['size']; kx=(b['x1']-b['x0'])/W
def match(patch, smin=1.2,smax=5):
  pg=cv2.cvtColor(patch[:,:,:3],cv2.COLOR_RGB2GRAY); best=(-1,)
  for s in np.arange(smin,smax,0.05):
    p=cv2.resize(pg,None,fx=s,fy=s); m=cv2.resize(patch[:,:,3],None,fx=s,fy=s)
    if p.shape[0]>=rg.shape[0] or p.shape[1]>=rg.shape[1]: continue
    res=cv2.matchTemplate(rg,p,cv2.TM_CCOEFF_NORMED,mask=(m>128).astype(np.uint8)*255); res=np.nan_to_num(res,nan=-1,posinf=-1,neginf=-1)
    _,mx,_,loc=cv2.minMaxLoc(res)
    if mx>best[0]: best=(float(mx),float(s),loc,p.shape)
  return best
out={}
m=S['cells']['v_m']['m']; mw,mh=S['mouth'][2],S['mouth'][3]
bm=match(at[m[1]:m[1]+mh,m[0]:m[0]+mw]); print('mouth',bm[:3])
def rect(bm):
  px,py=bm[2]; h,w=bm[3]
  return [b['x0']+px*kx, b['y1']-py*kx, w*kx, h*kx]
out['mouth']=rect(bm); out['mouthScore']=bm[0]
if 'e' in S['cells']['v_m']:
  e=S['cells']['v_m']['e']; ew,eh=S['eyes'][2],S['eyes'][3]
  be=match(at[e[1]:e[1]+eh,e[0]:e[0]+ew], bm[1]*0.85, bm[1]*1.2); print('eyes',be[:3]); out['eyes']=rect(be); out['eyesScore']=be[0]
R0=json.load(open(f'{F}/{pid}.json'))['front']
mc=R0['mouth']; k=out['mouth'][2]/mw   # mesh units per rig px
mx=out['mouth'][0]+out['mouth'][2]/2; my=out['mouth'][1]-out['mouth'][3]/2
out['eyeC']=[[mx+(e[0]-mc[0])*k, my-(e[1]-mc[1])*k] for e in R0['eyes']]
out['eyeR']=[R0['eyeW']*k*0.62, R0['eyeW']*k*0.52]
out['k']=k
gg=cv2.medianBlur(rg,7)
cs=cv2.HoughCircles(gg,cv2.HOUGH_GRADIENT,dp=1.2,minDist=100,param1=100,param2=22,minRadius=28,maxRadius=75)
cs=[] if cs is None else cs[0]
def px_of(c): return ((c[0]-b['x0'])/kx*1.0, (b['y1']-c[1])/kx)
newC=[];rs=[]
for c in out['eyeC']:
  p=px_of(c); best=None
  for q in cs:
    d=((q[0]-p[0])**2+(q[1]-p[1])**2)**.5
    if d<130 and (best is None or d<best[0]): best=(d,q)
  if best: newC.append([float(b['x0']+best[1][0]*kx), float(b['y1']-best[1][1]*kx)]); rs.append(float(best[1][2]))
  else: newC.append(c)
print('hough eyes',len(rs),rs)
if len(rs)==2:
  out['eyeC']=newC; r=np.mean(rs)*kx; out['eyeR']=[float(r*1.75),float(r*1.5)]
S0=json.load(open('apps/web/public/lab/member3d-head/states.json')); S0[pid]['reg']=out; json.dump(S0,open('apps/web/public/lab/member3d-head/states.json','w')); print(out)
