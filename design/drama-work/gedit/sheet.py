import sys
from PIL import Image,ImageDraw,ImageFont
G,ids,out=sys.argv[1],sys.argv[2].split(','),sys.argv[3]
F=ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',22)
sh=Image.new('RGB',(1920,len(ids)*390),'white');d=ImageDraw.Draw(sh)
for q,i in enumerate(ids):
  for c,f in enumerate([f'h/{i}.jpg',f'{G}/{i}_a.jpg',f'{G}/{i}_b.jpg']):
    try: sh.paste(Image.open(f).convert('RGB').resize((640,360)),(c*640,q*390+30))
    except Exception as e: pass
    d.text((c*640+4,q*390+3),f'{i} {"hab"[c]}',font=F,fill='black')
sh.save(out)
