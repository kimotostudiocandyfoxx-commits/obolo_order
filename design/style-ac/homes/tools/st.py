import sys
sys.path.insert(0,'/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/style-ac/work')
from comp import *
S='/tmp/claude-0/wt-homes/design/style-ac/homes/stage/'
PICK={'moon':'a','saturn':'b','jupiter':'a','mercury':'b','mars':'a','venus':'a','uranus':'c','pluto':'d','neptune':'a'}
OFF={'moon':0.0,'saturn':1.0,'jupiter':0.5,'mercury':0.6,'mars':0.7,'venus':0.6,'uranus':0.1,'pluto':0.3,'neptune':0.8}
def stg(n):
    bg=Image.open(S+f'{n}-{PICK[n]}.jpg').convert('RGB'); s=H/bg.height
    bg=bg.resize((round(bg.width*s),H),Image.LANCZOS); x=round((bg.width-W)*OFF[n])
    return bg.crop((x,0,x+W,H)).convert('RGBA')
