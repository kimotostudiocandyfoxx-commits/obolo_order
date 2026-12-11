from PIL import Image, ImageDraw, ImageFont
F='/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
f1=ImageFont.truetype(F,34);f2=ImageFont.truetype(F,22);f3=ImageFont.truetype(F,18)
BG=(14,16,26);GOLD=(240,214,150);GREY=(170,170,185)
def shot(n,crop=None,w=300):
    im=Image.open('shots/'+n).convert('RGB')
    if crop: im=im.crop((0,0,im.width,int(im.height*crop)))
    return im.resize((w,int(im.height*w/im.width)))
# sheet 1: options
cols=[('A','tc','s','A 日本語だけ（参考）'),('B','tc','s','B 英語だけ（参考）'),('C','tc','s','C 後ろに半透明の日本語＋英語'),('D','tc','s','D 英語＋下に小さく日本語'),('C','tl','s','C を左上に'),('D','tl','s','D を左上に')]
rows=['jupiter','uranus','neptune'];W=300;cr=0.34
h=shot('jupiter-A-tc-s.png',cr).height
S=Image.new('RGB',(40+len(cols)*(W+16),110+len(rows)*(h+24)+90),BG);d=ImageDraw.Draw(S)
d.text((40,24),'ホームの星の名前：4つの見せ方（アイコンなし・押すボタンではない「いまここ」の表示）',font=f1,fill=GOLD)
for i,(o,pos,sz,lab) in enumerate(cols):
    d.text((40+i*(W+16),78),lab,font=f3,fill=GOLD if o in 'CD' and pos=='tc' else GREY)
for r,p in enumerate(rows):
    for i,(o,pos,sz,lab) in enumerate(cols):
        S.paste(shot(f'{p}-{o}-{pos}-{sz}.png',cr),(40+i*(W+16),110+r*(h+24)))
y=110+len(rows)*(h+24)+10
d.text((40,y),'文字はすべて画面上の本物の文字（画像ではない）。英語：Cinzel／日本語：Shippori Mincho B1（Google Fonts）。上の帯はいまのアプリのまま。',font=f3,fill=GREY)
d.text((40,y+30),'C は明るい背景（天王星）だと後ろの日本語が見えにくい。D はどの星でも両方読める。真ん中の方が左上より落ち着いて見える。',font=f3,fill=GREY)
S.save('names-compare.jpg',quality=90)
# sheet 2: arrival frames + all 9
pl=[('moon','月'),('saturn','土星'),('jupiter','木星'),('mercury','水星'),('mars','火星'),('venus','金星'),('uranus','天王星'),('pluto','冥王星'),('neptune','海王星')]
W2=240;h2=shot('moon-D-tc-s.png',None,W2).height
S2=Image.new('RGB',(40+9*(W2+14),120+2*(h2+50)),BG);d=ImageDraw.Draw(S2)
d.text((40,24),'おすすめ D・上の真ん中：着いた時は大きく（2〜3秒）→ 小さく控えめに残る',font=f1,fill=GOLD)
d.text((40,74),'上の段：着いた瞬間（大きく出る）　下の段：2〜3秒後（小さくなって残る）',font=f2,fill=GREY)
for i,(p,ja) in enumerate(pl):
    x=40+i*(W2+14)
    S2.paste(shot(f'{p}-D-tc-big.png',None,W2),(x,120));d.text((x,120+h2+8),ja+'・着いた時',font=f3,fill=GOLD)
    S2.paste(shot(f'{p}-D-tc-s.png',None,W2),(x,120+h2+50));d.text((x,120+2*h2+58),ja+'・その後',font=f3,fill=GREY)
S2.save('names-arrival.jpg',quality=88)
# sheet 3: C vs D arrival on 3 planets
S3=Image.new('RGB',(40+6*(W2+14),140+h2+40),BG);d=ImageDraw.Draw(S3)
d.text((40,24),'着いた時の大きい表示：C と D のくらべ',font=f1,fill=GOLD)
i=0
for p,ja in [('jupiter','木星'),('uranus','天王星'),('neptune','海王星')]:
    for o in 'CD':
        x=40+i*(W2+14);d.text((x,90),f'{ja}・{o}',font=f2,fill=GOLD);S3.paste(shot(f'{p}-{o}-tc-big.png',None,W2),(x,130));i+=1
S3.save('names-arrival-cd.jpg',quality=88)
