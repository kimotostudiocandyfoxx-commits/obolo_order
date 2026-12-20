import numpy as np
from PIL import Image, ImageFilter
D='/tmp/claude-0/wt-stickers/design/concepts/moon/stickers/run1'
bg=(196,198,212)
def L(p):
    i=Image.open(p).convert('RGBA');b=Image.new('RGBA',i.size,bg+(255,));b.alpha_composite(i);return b.convert('RGB')
rows=[('e01','neutral'),('e03','laugh'),('e07','surprised'),('e03','angry')]
W,H=512,768
s=Image.new('RGB',(W*4//1*1,H*len(rows)//2*1))
s=Image.new('RGB',(256*4,384*len(rows)))
for r,(f,e) in enumerate(rows):
    c=L(f'{D}/key/{f}-{e}-c.webp');o=L(f'{D}/key/{f}-{e}-o.webp')
    d=np.abs(np.array(c).astype(int)-np.array(o).astype(int)).sum(2)
    dm=Image.fromarray(np.clip(d*2,0,255).astype('uint8')).convert('RGB')
    # head-only composite: open's head region pasted over closed with feathered mask
    ca=np.array(Image.open(f'{D}/key/{f}-{e}-c.webp').convert('RGBA'));ys=np.where(ca[...,3]>128)[0];y0,y1=ys.min(),ys.max();Hh=y1-y0
    m=Image.new('L',(512,768),0);from PIL import ImageDraw
    ImageDraw.Draw(m).rectangle([0,0,512,int(y0+.36*Hh)],fill=255);m=m.filter(ImageFilter.GaussianBlur(10))
    comp=Image.composite(o,c,m)
    for k,im in enumerate([c,o,dm,comp]): s.paste(im.resize((256,384)),(k*256,r*384))
s.save('/tmp/claude-0/stickers/pairs-diff.jpg',quality=88)
