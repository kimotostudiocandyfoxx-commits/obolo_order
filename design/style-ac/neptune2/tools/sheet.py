from PIL import Image,ImageDraw,ImageFont
S='/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/'
F=ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf',26);FT=ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf',36);FS=ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf',21)
cols=[(S+'oldnew/shots/old-phone-neptune-real.png','前のホーム（AC前）','海の中・泡がたくさん'),
 (S+'figmodes/shots/phone-neptune-sample.png','いまの新しいホーム','嵐の崖と海の上'),
 (S+'nep2/m-split-a.jpg','A 海の上＋海の中（えらんだ1枚）','上は空と島、下は海の底'),
 (S+'nep2/m-split-d.jpg','A 別案','オーロラの空・貝の家'),
 (S+'nep2/m-under-a.jpg','B 全部海の中（おすすめ）','見上げると光の水面'),
 (S+'nep2/m-under-b.jpg','B 別案','明るい神殿の海')]
CW,CH=390,844;G=24;top=110
w=Image.new('RGB',(G+len(cols)*(CW+G),top+CH+110),(16,17,26));d=ImageDraw.Draw(w)
d.text((G,28),'海王星のホーム：前／いま／A 海の上と海の中／B 全部海の中（スマホ縦・人の並べ方は同じ）',font=FT,fill=(240,215,150))
for i,(f,t,sub) in enumerate(cols):
    x=G+i*(CW+G); im=Image.open(f).convert('RGB'); im=im.resize((CW,int(im.height*CW/im.width)))
    w.paste(im.crop((0,0,CW,CH)),(x,top)); d.text((x,top-34),t,font=F,fill=(235,235,240)); d.text((x,top+CH+12),sub,font=FS,fill=(190,190,205))
w.save(S+'nep2/neptune-compare.jpg',quality=88)
st=['split-a','split-b','split-c','split-d','under-a','under-b']
w2=Image.new('RGB',(G+6*(300+G),110+450+60),(16,17,26));d=ImageDraw.Draw(w2)
d.text((G,28),'海王星：生成した舞台6枚（人なし）',font=FT,fill=(240,215,150))
for i,n in enumerate(st):
    x=G+i*(300+G); im=Image.open('/tmp/claude-0/wt-nep2/design/style-ac/neptune2/stage/'+n+'.jpg').convert('RGB').resize((300,450)); w2.paste(im,(x,110))
    lab={'split-a':'A1（えらんだ）','split-b':'A2','split-c':'A3','split-d':'A4（別案）','under-a':'B1（えらんだ）','under-b':'B2（別案）'}[n]
    d.text((x,110+458),lab,font=F,fill=(235,235,240))
w2.save(S+'nep2/neptune-stages.jpg',quality=88)
