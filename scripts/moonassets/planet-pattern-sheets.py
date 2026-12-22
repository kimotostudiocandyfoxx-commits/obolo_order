"""contact sheets for the colour patterns.  usage: python3 planet-pattern-sheets.py <planet-discs dir> <patterns.json>"""
import sys,json,itertools,importlib.util,numpy as np
from PIL import Image,ImageDraw,ImageFont
here=__file__.rsplit('/',1)[0]
spec=importlib.util.spec_from_file_location('pcl',here+'/planet-color-lib.py');P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
D,pj=sys.argv[1:3];pats=json.load(open(pj));R=json.load(open(f'{D}/analysis/pattern-mean-colours.json'))
F=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',s)
NAVY,WHITE=(22,33,62),(255,255,255)
REC={'moon':'P2','mercury':'P2','venus':'P2','mars':'P2','saturn':'P1','uranus':'P1','neptune':'P2','pluto':'P3','jupiter':'J2'}
JA={'moon':'月','jupiter':'木星','mercury':'水星','venus':'金星','mars':'火星','saturn':'土星','uranus':'天王星','neptune':'海王星','pluto':'冥王星'}
def disc(pl,pn,c):
    f=f'{D}/patterns/{pl}-{pn}.png';im=Image.open(f).convert('RGBA').resize((c,c),Image.LANCZOS);return im
def cell(bg,pl,pn,c):
    t=Image.new('RGB',(c,c),bg);im=disc(pl,pn,c);t.paste(im,(0,0),im);return t
def sheet(pl):
    c=300;cols=['now','P1','P2','P3'];W=c*4+20;H=40+2*c+170;im=Image.new('RGB',(W,H),'#fbf8f3');d=ImageDraw.Draw(im)
    d.text((12,8),f"{JA[pl]} ({pl})  現在 / P1 / P2 / P3   実際: {pats[pl]['real']}",font=F(18),fill='#333')
    for i,pn in enumerate(cols):
        x=10+i*c
        for r,bg in enumerate([NAVY,WHITE]):
            im.paste(cell(bg,pl,pn,c),(x,40+r*c));d.text((x+6,44+r*c),'now' if pn=='now' else pn,font=F(16),fill='#eee' if r==0 else '#333')
        if pn!='now':
            p=pats[pl][pn]
            for k,key in enumerate(['dark','mid','light']+(['accent'] if 'accent' in p else [])):
                d.rectangle([x+k*72,40+2*c+8,x+k*72+66,40+2*c+40],fill=p[key],outline='#999');d.text((x+k*72,40+2*c+42),p[key],font=F(11),fill='#444')
            t=p['jp'];
            for li in range(0,len(t),16):d.text((x,40+2*c+62+(li//16)*18),t[li:li+16],font=F(13),fill='#333')
    im.save(f'{D}/sheets/pattern-{pl}.png')
for pl in pats:sheet(pl)
# overview: rows = planets, columns = now P1 P2 P3, navy | white
pls=['moon','jupiter','mercury','venus','mars','saturn','uranus','neptune','pluto'];c=170
im=Image.new('RGB',(2*(4*c+10)+80,len(pls)*c+40),'#888');d=ImageDraw.Draw(im)
for side,bg in enumerate([NAVY,WHITE]):
    ox=70+side*(4*c+20)
    d.rectangle([ox-6,0,ox+4*c+4,im.height],fill=bg)
    for i,t in enumerate(['now','P1','P2','P3']):d.text((ox+i*c+8,6),t if pls[0]!='jupiter' else t,font=F(16),fill='#eee' if side==0 else '#333')
    for r,pl in enumerate(pls):
        for i,pn in enumerate(['now','P1','P2','P3']):
            q=pn if pl!='jupiter' else {'now':'now','P1':'J2','P2':'J2','P3':'J2'}[pn]
            if pl=='jupiter' and pn!='now' and pn!='P1':continue
            t=cell(bg,pl,q,c);im.paste(t,(ox+i*c,30+r*c))
for r,pl in enumerate(pls):d.text((6,30+r*c+c//2),JA[pl],font=F(16),fill='#eee')
d.text((70+4*c+30,12),'',font=F(10))
im.save(f'{D}/sheets/pattern-overview.png')
# 9-disc sets
def strip(name,sel,note):
    c=190;im=Image.new('RGB',(c*9,2*c+60),'#fbf8f3');d=ImageDraw.Draw(im);d.text((8,6),name+'   '+note,font=F(16),fill='#333')
    for r,bg in enumerate([NAVY,WHITE]):
        for i,pl in enumerate(pls):im.paste(cell(bg,pl,sel[pl],c),(i*c,30+r*c))
    for i,pl in enumerate(pls):d.text((i*c+6,34),f"{JA[pl]} {sel[pl]}",font=F(13),fill='#ddd')
    im.save(f'{D}/sheets/set-{name}.png')
def stat(sel):
    cols={pl:R[pl][sel[pl]] for pl in pls};out=[]
    for k in ['normal','protan','deutan','tritan']:
        cc={p:P.sim(P.hex2rgb(cols[p]),k) for p in pls};dd=sorted((float(P.de2000(cc[a],cc[b])),a,b) for a,b in itertools.combinations(pls,2))[0];out.append(f"{k[:3]} {dd[0]:.1f} {dd[1][:3]}-{dd[2][:3]}")
    return ' | '.join(out)
for n in ['P1','P2','P3']:
    sel={pl:(n if pl!='jupiter' else 'J2') for pl in pls};strip('all-'+n,sel,stat(sel))
strip('recommended',REC,stat(REC));print('REC',stat(REC))
