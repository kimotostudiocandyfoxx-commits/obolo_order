"""round 3: references (Pluto lilac + book in 4 sizes/tilts) and jobs-round3.json (Pluto A-D, Uranus U-A..U-C).  usage: python3 planet-disc-round3.py <planet-discs dir>"""
import sys,json,importlib.util,numpy as np
from PIL import Image,ImageDraw,ImageFilter
D=sys.argv[1]
def load():
    return np.asarray(Image.open(f'{D}/patterns/pluto-P1.png').convert('RGBA')).astype(float)/255
def cover(a,cx,cy,r):
    H=a.shape[0];yy,xx=np.mgrid[0:H,0:H];d=np.hypot(xx-cx,yy-cy);m=(d>r)&(d<r*1.5)&(a[...,3]>0.9);col=np.median(a[...,:3][m],0)
    w=np.clip((r-d)/(r*0.25),0,1)[...,None];a[...,:3]=a[...,:3]*(1-w)+col*w;return a
def book(H,cx,cy,s,deg):
    im=Image.new('L',(H*2,H*2),0);d=ImageDraw.Draw(im);c=H
    d.polygon([(c-s,c-s*0.55),(c-s*0.08,c-s*0.42),(c-s*0.08,c+s*0.6),(c-s,c+s*0.48)],fill=255)
    d.polygon([(c+s,c-s*0.55),(c+s*0.08,c-s*0.42),(c+s*0.08,c+s*0.6),(c+s,c+s*0.48)],fill=255)
    im=im.rotate(deg,resample=Image.BICUBIC,center=(c,c)).filter(ImageFilter.GaussianBlur(1.2))
    full=Image.new('L',(H,H),0);full.paste(im,(int(cx-c),int(cy-c)));return np.asarray(full)/255>0.5
def paint(a,mask):
    soft=np.asarray(Image.fromarray((mask*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))).astype(float)/255*0.62
    a[...,:3]=a[...,:3]*(1-soft[...,None])+soft[...,None];return a
VAR={'A':(0.0,0.085,0.60,0.54),'B':(-15,0.055,0.62,0.52),'C':(20,0.115,0.60,0.56),'D':(-25,0.10,0.40,0.64)}   # tilt deg, size (fraction of H), x, y
for k,(deg,s,x,y) in VAR.items():
    a=load();H=a.shape[0];a=cover(a,H*0.685,H*0.52,H*0.20);a=paint(a,book(H,H*x,H*y,H*s,deg))
    im=Image.fromarray((a*255).round().astype(np.uint8),'RGBA').resize((768,768),Image.LANCZOS);b=Image.new('RGB',(768,768),(255,255,255));b.paste(im,(0,0),im);b.save(f'{D}/refs/r3-pluto-{k}.png')
base=json.load(open(f'{D}/jobs-round2.json'));byid={j['id']:j for j in base}
COMMON=byid['PLUTO_P3']['prompt'].split('SUBJECT:')[0];TAIL='BACKGROUND:'+byid['PLUTO_P3']['prompt'].split('BACKGROUND:')[1]
ICON=' in the same style as the icons of the other discs (small, pale, painted, slightly embossed)'
NOHEART=' The surface must have NO heart shape and no heart-shaped region: only soft lilac mottling.'
desc={'A':('a MEDIUM-sized open book icon, upright (not tilted), on the right-centre of the body','r3-pluto-A.webp'),
 'B':('a SMALL open book icon, tilted about 15 degrees counter-clockwise, on the body','r3-pluto-B.webp'),
 'C':('a LARGE open book icon, tilted about 20 degrees clockwise, on the body','r3-pluto-C.webp'),
 'D':('a MEDIUM-LARGE open book icon tilted about 25 degrees counter-clockwise, placed slightly lower-left of the centre of the body','r3-pluto-D.webp')}
jobs=[]
for k,(t,ref) in desc.items():
    jobs.append({"id":f"PLUTO_BOOK_{k}","ref":f"{D}/refs/{ref}","bg":"transparent","prompt":COMMON+"SUBJECT: a round planet in the ORIGINAL soft lilac / lavender of the app's Pluto disc, with gentle lilac mottling and soft paler lilac clouds. ICON: "+t+", pale soft-white painted"+ICON+"."+NOHEART+" COLOURS: lilac body (darkest #C2A4E4, main #CDB1EA, lightest #EBDFF7; these are the most saturated and darkest they may get); NOT tan, NOT cream, NOT brown. "+TAIL})
UBASE='a round planet, pale ice-blue base (#9FD3F0 darkest, #B0DDF5 main, #E4F5FD lightest), its thin tilted ring fully visible tip to tip; the inside of the ring (between ring and planet) is plain see-through background, never white paper. ICON: a small, pale, soft-white painted HEART icon on the body'+ICON+'; there is NO cube anywhere. '
U={'UA':('r2-uranus-pink-heart.webp','PAINTING: a soft vertical watercolour wash, aqua (#A8E2EA) at the top fading to pale blue (#C6E4F6) at the bottom, with a few thin pale-pink horizontal bands (#F8D3E0); the ring is pale sakura pink #F9CBDB.'),
 'UB':('pat-uranus-P1-heart.webp','PAINTING: gentle horizontal pastel bands of ice blue (#B0DDF5), milky cream (#F6EFE2) and pale lilac-pink (#E9D9EE), soft wet edges; the ring is cream (#F4ECDD).'),
 'UC':('r2-uranus-pink-heart.webp','PAINTING: hazy cloud-like watercolour blooms in ice blue (#B0DDF5, paler #E4F5FD), with a soft sakura-pink blush (#F8D3E0) on one side of the body like a cheek; the ring is pale pink #F9CBDB.')}
for k,(ref,t) in U.items():
    jobs.append({"id":f"URANUS_{k}","ref":f"{D}/refs/{ref}","bg":"transparent","prompt":COMMON+"SUBJECT: "+UBASE+t+" Light, airy pastel only; clearly different from a lilac Pluto and from a deep blue Neptune. "+TAIL})
json.dump(jobs,open(f'{D}/jobs-round3.json','w'),indent=1,ensure_ascii=False);print(len(jobs))
