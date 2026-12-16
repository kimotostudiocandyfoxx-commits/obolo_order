"""Base data for the face-state overlay: patch registration in the painted head views + chin estimate. Writes states.json."""
import json,cv2,numpy as np
from PIL import Image
F='apps/web/public/rig/member-43d/faces'; out={}
def match(hg,patch):
  pg=cv2.cvtColor(patch[:,:,:3],cv2.COLOR_RGB2GRAY); best=(-1,)
  for s in np.arange(0.5,2.4,0.04):
    p=cv2.resize(pg,None,fx=s,fy=s); m=cv2.resize(patch[:,:,3],None,fx=s,fy=s)
    if p.shape[0]>=hg.shape[0] or p.shape[1]>=hg.shape[1]: continue
    res=cv2.matchTemplate(hg,p,cv2.TM_CCOEFF_NORMED,mask=(m>128).astype(np.uint8)*255); res=np.nan_to_num(res,nan=-1,posinf=-1,neginf=-1)
    _,mx,_,loc=cv2.minMaxLoc(res)
    if mx>best[0]: best=(float(mx),float(s),[int(loc[0]),int(loc[1])])
  return best
for pid,ears in [('p1','fox'),('p5','cat'),('p7','fox')]:
  R=json.load(open(f'{F}/{pid}.json'))['front']; st=R['states']
  at=np.array(Image.open(f'{F}/{pid}-front-states.webp').convert('RGBA'))
  head=np.array(Image.open(f'{F}/{pid}-head-{ears}-front.webp').convert('RGBA')); hg=cv2.cvtColor(head[:,:,:3],cv2.COLOR_RGB2GRAY)
  o={'img':[head.shape[1],head.shape[0]],'cells':st['cells'],'mouth':st['mouth'],'eyes':st['eyes'],'skin':R['skin']}
  m=st['cells']['v_m']['m']; o['mouthReg']=match(hg,at[m[1]:m[1]+st['mouth'][3],m[0]:m[0]+st['mouth'][2]])
  mc=o['mouthReg'][2][1]+st['mouth'][3]*o['mouthReg'][1]/2
  if 'e' in st['cells']['v_m']:
    e=st['cells']['v_m']['e']; o['eyeReg']=match(hg,at[e[1]:e[1]+st['eyes'][3],e[0]:e[0]+st['eyes'][2]]); ec=o['eyeReg'][2][1]+st['eyes'][3]*o['eyeReg'][1]*0.5
  else: ec=mc-78
  o['chinPx']=mc+(mc-ec)*0.85
  out[pid]=o
json.dump(out,open('apps/web/public/lab/member3d-head/states.json','w'))
