import sys,os
sys.path.insert(0,os.path.dirname(__file__))
from mini import *
OUT='/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/miniusers/'
R='/tmp/claude-0/wt-miniusers/design/style-ac/mini-users/refs/'
cols=[('look','元の姿（ACペルソナ）',None),('A-c','A いまのミニ（土星）','saturnChibi'),('A-j','A いまのミニ（木星）','jupiter'),('D-c','D 安い＋AC参照（土星）','saturnChibi'),('D-j','D 安い＋AC参照（木星）','jupiter')]
S=200; S2=Image.new('RGB',(170+len(cols)*(S+10),70+8*(S+10)),(14,16,26)); d=ImageDraw.Draw(S2)
for j,(k,t,f) in enumerate(cols): d.text((170+j*(S+10),24),t,font=font(17),fill=(230,230,240))
for i,p in enumerate(PP):
    y=70+i*(S+10); d.text((16,y+S//2-12),NAMES[p],font=font(26),fill=COL[p])
    for j,(k,t,f) in enumerate(cols):
        if k=='look': im=Image.open(R+f'look-{PP[p]}.jpg').convert('RGBA')
        else: im=Image.open(FIG+f'{"ac2/" if k.startswith("D") else ""}{PP[p]}__{f}.png').convert('RGBA')
        im.thumbnail((S,S)); bg=Image.new('RGBA',(S,S),(70,72,88,255)); bg.alpha_composite(im,((S-im.width)//2,(S-im.height)//2)); S2.paste(bg.convert('RGB'),(170+j*(S+10),y))
S2.save(OUT+'sheet-people.jpg',quality=88)
