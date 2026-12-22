"""swatch sheets (PNG): per palette 8 planet swatches (normal + protan / deutan / tritan simulation) and the CIEDE2000 distance matrix.  usage: python3 planet-palette-sheets.py <palettes.json> <out dir>"""
import sys,json,itertools,importlib.util,numpy as np
from PIL import Image,ImageDraw,ImageFont
here=__file__.rsplit('/',1)[0]
spec=importlib.util.spec_from_file_location('pcl',here+'/planet-color-lib.py');P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
pal=json.load(open(sys.argv[1]));out=sys.argv[2]
PL=['jupiter','saturn','mercury','venus','mars','uranus','neptune','pluto']
JA={'jupiter':'木星 絵','saturn':'土星 声','mercury':'水星 曲','venus':'金星 ラジオ','mars':'火星 映像','uranus':'天王星 3D','neptune':'海王星 ゲーム','pluto':'冥王星 本'}
NAMES={'current':'現在 (member colour tokens)','A':'案A ホイール (hue wheel)','B':'案B 明度ずらし (lightness stagger) ★おすすめ','C':'案C ココア (earth accent)'}
F=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',s)
def sheet(name,p):
    SW=150;W=130+SW*8+20;rows=['normal','protan','deutan','tritan']
    H=60+len(rows)*(SW*0.62+24)+30+9*34+30;im=Image.new('RGB',(W,int(H)),'#fbf8f3');d=ImageDraw.Draw(im)
    d.text((16,12),NAMES.get(name,name),font=F(22),fill='#333')
    y=54
    for k in rows:
        d.text((10,y+SW*0.25),{'normal':'通常','protan':'P型(赤弱)','deutan':'D型(緑弱)','tritan':'T型(青弱)'}[k],font=F(14),fill='#555')
        for i,pl in enumerate(PL):
            c=P.sim(P.hex2rgb(p[pl]),k);x=130+i*SW
            d.rounded_rectangle([x+4,y,x+SW-4,y+SW*0.62],14,fill=P.rgb2hex(c),outline='#9a8f80')
            if k=='normal':
                d.text((x+10,y+8),JA[pl],font=F(13),fill='#4a3f33');d.text((x+10,y+SW*0.62-24),p[pl],font=F(14),fill='#4a3f33')
        y+=SW*0.62+24
    # distance matrix (normal vision, CIEDE2000)
    y+=6;d.text((10,y),'CIEDE2000 距離 (通常視覚)  赤 < 15 = 近すぎ / 橙 < 20',font=F(14),fill='#333');y+=26
    cs={i:P.hex2rgb(p[i]) for i in PL};cw=64
    for j,pl in enumerate(PL):d.text((130+j*cw+6,y),pl[:5],font=F(12),fill='#555')
    y+=20
    for i,a in enumerate(PL):
        d.text((10,y+8),a,font=F(13),fill='#555')
        for j,b in enumerate(PL):
            v=float(P.de2000(cs[a],cs[b])) if i!=j else 0;x=130+j*cw
            col='#eee' if i==j else ('#f2a0a0' if v<15 else '#f6cf9a' if v<20 else '#cfe8c8')
            d.rectangle([x,y,x+cw-3,y+28],fill=col);d.text((x+16,y+6),'-' if i==j else f'{v:.0f}',font=F(14),fill='#333')
        y+=32
    im.save(f'{out}/palette-{name}.png')
for n,p in pal.items():sheet(n,p)
