import sys
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageFont
W,H=390,844
WT='/tmp/claude-0/wt-motion/'
S='/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/motion/'
st=Image.open(WT+'apps/web/public/ac/stage/mercury.webp').convert('RGB')
s=max(W/st.width,H/st.height); sw,sh=round(st.width*s),round(st.height*s)
bg=st.resize((sw,sh),Image.LANCZOS); x0=round((W-sw)*0.5); y0=round((H-sh)*0.4)
base=Image.new('RGB',(W,H)); base.paste(bg,(x0,y0))
# rows: (feet y, h, xs) — the stage's crowd rows plus the near row
rows=[(0.69,0.13,[0.11,0.89]),(0.575,0.09,[0.13,0.37,0.63,0.87]),(0.505,0.066,[0.24,0.76])]
spots=[(x,f,h) for f,h,xs in rows for x in xs]
def fx(im,rim):
    im=im.convert('RGBA'); a=im.split()[3]
    rgb=ImageEnhance.Color(im.convert('RGB')).enhance(0.9); rgb=ImageEnhance.Brightness(rgb).enhance(0.96)
    out=Image.merge('RGBA',(*rgb.split(),a))
    glow=Image.new('RGBA',im.size,rim+(0,)); ga=a.filter(ImageFilter.GaussianBlur(6)).point(lambda v:int(v*0.55)); glow.putalpha(ga)
    c=Image.new('RGBA',im.size,(0,0,0,0)); c.alpha_composite(glow); c.alpha_composite(out); return c
def mock(files,label,rim=(159,243,230)):
    m=base.copy().convert('RGBA')
    for (x,f,h),fp in sorted(zip(spots,files),key=lambda t:t[0][1]):
        im=Image.open(fp).convert('RGBA'); bb=im.getbbox(); im=im.crop(bb)
        th=round(h*H*1.25); tw=round(im.width*th/im.height); im=im.resize((tw,th),Image.LANCZOS); im=fx(im,rim)
        px=round(x*W-tw/2); py=round(f*H-th)
        # its reflection on the sea
        ref=im.transpose(Image.FLIP_TOP_BOTTOM).filter(ImageFilter.GaussianBlur(2)); ra=ref.split()[3].point(lambda v:int(v*0.28)); ref.putalpha(ra)
        g=Image.new('L',ref.size); gd=ImageDraw.Draw(g)
        for yy in range(ref.height): gd.line([(0,yy),(ref.width,yy)],fill=int(255*max(0,1-yy/(ref.height*0.6))))
        ref.putalpha(Image.composite(ra,Image.new('L',ref.size,0),g))
        m.alpha_composite(ref,(px,py+th-4)); m.alpha_composite(im,(px,py))
    d=ImageDraw.Draw(m); 
    return m.convert('RGB')
if __name__=='__main__':
    pass
