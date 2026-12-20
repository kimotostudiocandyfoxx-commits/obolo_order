from PIL import Image, ImageDraw
import sys,os
D='/tmp/claude-0/wt-stickers/design/concepts/moon/stickers/run1'
OR='/tmp/claude-0/wt-stickers/apps/web/public/lab/chibi2d'
E=['neutral','happy','laugh','surprised','sad','angry','shy','thinking']
w,h=256,384
def L(p):
    i=Image.open(p).convert('RGBA').resize((w,h),Image.LANCZOS);b=Image.new('RGBA',(w,h),(196,198,212,255));b.alpha_composite(i);return b.convert('RGB')
for f in ['e01','e03','e07']:
    s=Image.new('RGB',(w*8,h*2+0),(255,255,255));d=ImageDraw.Draw(s)
    for c,e in enumerate(E):
        for r,m in enumerate('co'):
            s.paste(L(f'{D}/key/{f}-{e}-{m}.webp'),(c*w,r*h))
        d.text((c*w+6,4),e,fill=(0,0,0))
    s.save(f'/tmp/claude-0/stickers/sheet-{f}.jpg',quality=88)
# before/after
for f in ['e01','e03','e07']:
    s=Image.new('RGB',(w*9,h),(255,255,255))
    s.paste(L(f'{OR}/{f}.webp'),(0,0))
    for c,e in enumerate(E): s.paste(L(f'{D}/key/{f}-{e}-c.webp'),((c+1)*w,0))
    s.save(f'/tmp/claude-0/stickers/ba-{f}.jpg',quality=88)
# seeds e01
s=Image.new('RGB',(w*8,h*2))
for c,e in enumerate(E):
    s.paste(L(f'{D}/key/e01-{e}-c.webp'),(c*w,0)); s.paste(L(f'{D}/key/e01-{e}-c.s2.webp'),(c*w,h))
s.save('/tmp/claude-0/stickers/seeds-e01.jpg',quality=88)
