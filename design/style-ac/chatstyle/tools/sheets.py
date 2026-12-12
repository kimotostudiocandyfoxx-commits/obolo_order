from PIL import Image, ImageDraw, ImageFont
import sys
S=sys.argv[1]
F='/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
f=ImageFont.truetype(F,28); fs=ImageFont.truetype(F,20)
names={'p1':'みお・光の神官','p2':'そうた・ストリートの旅人','p3':'あや・星の航海士','p4':'けんと・戦いの魔法使い','p5':'まゆみ・錬金術師','p6':'ひろし・大魔導士','p7':'ふみえ・月の修道士','p8':'るい・月の吟遊詩人'}
W,H=230,330
sheet=Image.new('RGB',(W*12+40,(H+70)*2+80),(16,14,28)); d=ImageDraw.Draw(sheet)
d.text((20,16),'チャットの決めポーズ（L1 上品／L2 大げさ／L3 必殺）・試しの8人（架空）',fill=(245,215,140),font=f)
for k,(p,n) in enumerate(names.items()):
  r,c=divmod(k,4); x0=20+c*(W*3+10); y0=70+r*(H+70)
  d.text((x0,y0),n,fill=(235,230,250),font=fs)
  for j in range(3):
    im=Image.open(f'apps/web/public/lab/chatstyle/{p}-l{j+1}.webp').convert('RGBA'); im.thumbnail((W-8,H-10))
    bg=Image.new('RGBA',(W,H),(48,44,80,255)); bg.alpha_composite(im,((W-im.width)//2,H-im.height)); sheet.paste(bg.convert('RGB'),(x0+j*W,y0+28))
    d.text((x0+j*W+6,y0+30),['L1 上品','L2 大げさ','L3 必殺'][j],fill=(245,215,140),font=fs)
sheet.save(f'{S}/pose-sheet.jpg',quality=86)
moods=['bg-celebrate','bg-celebrate-b','bg-storm','bg-storm-b','bg-love','bg-love-b','bg-surprise','bg-surprise-b','bg-magic','bg-magic-b','bg-laugh','bg-laugh-b']
ja={'celebrate':'お祝い（金の光）','storm':'かなしい（月の雨）','love':'好き（ローズゴールドのオーロラ）','surprise':'びっくり（ルーンの雷）','magic':'魔法（星の魔法陣）','laugh':'笑い（光の紙ふぶき）'}
w,h=240,360
m=Image.new('RGB',(w*6+70,(h+50)*2+70),(16,14,28)); d=ImageDraw.Draw(m)
d.text((20,14),'チャットの気分の背景（新しい画風・人なし）A と B の2種類ずつ',fill=(245,215,140),font=f)
for i,b in enumerate(moods):
  r,c=divmod(i,6); im=Image.open(f'apps/web/public/lab/chatstyle/mood/{b}.webp').convert('RGB').resize((w,h)); x=20+c*(w+5); y=60+r*(h+50)
  m.paste(im,(x,y)); k=b[3:].replace('-b',''); d.text((x,y+h+6),('B ' if b.endswith('-b') else 'A ')+ja[k][:12],fill=(235,230,250),font=fs)
m.save(f'{S}/mood-sheet.jpg',quality=86)
