import sys, os
sys.path.insert(0,os.path.dirname(__file__))
from mini import *
from build import B
OUT='/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/miniusers/'
JA={'moon':'月の神殿','saturn':'土星','jupiter':'木星','mercury':'水星','uranus':'天王星'}
COLS=[('A0','A ミニ（いまの作り方・そのまま）'),('A','A ミニ＋なじませ加工（コードだけ）'),('B','B 等身大（いまのアプリ）'),('C','C 等身大1人＋ミニ'),('D2','D 安いモデル＋ACの参照')]
TW,TH=360,779
def tile(n,m):
    if m=='B': im=B(n)
    else:
        p=OUT+f'm-{n}-{m}.jpg'
        if not os.path.exists(p): return None
        im=Image.open(p)
    return im.convert('RGB').resize((TW,TH),Image.LANCZOS)
def sheet(n):
    cols=[(m,t) for m,t in COLS if tile(n,m) is not None]
    S=Image.new('RGB',(24+len(cols)*(TW+18),TH+150),(14,16,26)); d=ImageDraw.Draw(S)
    d.text((24,16),f'{JA[n]}：ふつうのユーザー8人（架空）をミニで並べると',font=font(34),fill=(245,230,190))
    for i,(m,t) in enumerate(cols):
        x=24+i*(TW+18); d.text((x,74),t,font=font(20),fill=(230,230,240)); S.paste(tile(n,m),(x,110))
    S.save(OUT+f'sheet-{n}.jpg',quality=88); return S
if __name__=='__main__':
    for n in (sys.argv[1:] or JA): sheet(n); print(n)
