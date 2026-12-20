import numpy as np, json, os
from PIL import Image, ImageDraw
R='/tmp/claude-0/wt-stickers/design/concepts/moon/stickers'
OR='/tmp/claude-0/wt-stickers/apps/web/public/lab/chibi2d'
E=['neutral','happy','laugh','surprised','sad','angry','shy','thinking']
w,h=256,384
def L(p):
    if not os.path.exists(p):
        b=Image.new('RGB',(w,h),(90,90,100));ImageDraw.Draw(b).text((8,h//2),'missing (cap)' if 'run2' in p else 'no flap',fill=(255,255,255));return b
    i=Image.open(p).convert('RGBA').resize((w,h),Image.LANCZOS);b=Image.new('RGBA',(w,h),(196,198,212,255));b.alpha_composite(i);return b.convert('RGB')
out='/tmp/claude-0/stickers'
for f in ['e01','e03','e07']:
    s=Image.new('RGB',(w*8,h*2),(255,255,255));d=ImageDraw.Draw(s)
    for c,e in enumerate(E):
        for r,m in enumerate('co'):
            s.paste(L(f'{R}/run2/key/{f}-{e}-{m}.webp'),(c*w,r*h))
        d.text((c*w+6,4),e,fill=(0,0,0))
    s.save(f'{out}/v2-sheet-{f}.jpg',quality=88)
    # before/after: original | run1 closed (row1) / run2 closed (row2)
    s=Image.new('RGB',(w*9,h*2))
    for r,run in enumerate(['run1','run2']):
        s.paste(L(f'{OR}/{f}.webp'),(0,r*h))
        for c,e in enumerate(E): s.paste(L(f'{R}/{run}/key/{f}-{e}-c.webp'),((c+1)*w,r*h))
    s.save(f'{out}/v2-ba-{f}.jpg',quality=88)
# metrics
def ld(p):
    return np.array(Image.open(p).convert('RGBA').resize((512,768))).astype(float)
def robe(a):
    r,g,b,al=[a[...,i] for i in range(4)]
    return (al>200)&(r>100)&((r-np.maximum(g,b))/np.maximum(r,1)>0.5)
res={}
for f in ['e01','e03','e07']:
    o=ld(f'{OR}/{f}.webp');om=o[...,3]>128;ys,xs=np.where(om);oy0,oy1=ys.min(),ys.max();oh=oy1-oy0
    ro=o[robe(o)][:,:3].mean(0);hb=int(oy0+.37*oh)
    for run in ['run1','run2']:
        rows=[]
        for e in E:
            p=f'{R}/{run}/key/{f}-{e}-c.webp'
            if not os.path.exists(p): continue
            a=ld(p);m=a[...,3]>128;ys,xs=np.where(m)
            top=m[:hb,80:432];ot=om[:hb,80:432]
            rd=np.linalg.norm(a[robe(a)][:,:3].mean(0)-ro)
            rows.append(((ys.max()-ys.min())/oh,(top&ot).sum()/(top|ot).sum(),rd,a[robe(a)][:,:3].std()))
        r=np.array(rows);res[f'{f}-{run}']=dict(n=len(rows),h_ratio=r[:,0].mean().round(3),headIoU=r[:,1].mean().round(3),headIoU_min=r[:,1].min().round(3),robeRGBdist=r[:,2].mean().round(1))
    # pair composite check
    d_out=[];d_in=[]
    for e in E:
        pc=f'{R}/run2/key/{f}-{e}-c.webp';po=f'{R}/run2/key/{f}-{e}-o.webp'
        if not(os.path.exists(pc) and os.path.exists(po)):continue
        c=ld(pc);op=ld(po);ys=np.where(c[...,3]>128)[0];y0=ys.min();H=ys.max()-y0
        bg=np.array([196,198,212.]);cp=lambda a:a[...,:3]*(a[...,3:4]/255)+bg*(1-a[...,3:4]/255)
        dd=np.abs(cp(c)-cp(op)).sum(2)>90
        zone=np.zeros_like(dd);zone[:int(y0+.37*H)+12,76:436]=True
        fig=(c[...,3]>128).sum()
        d_out.append(float((dd&~zone).sum()/max(1,dd.sum())));d_in.append(float(dd.sum()/fig))
    res[f'{f}-pairs']=dict(n=len(d_out),changed_outside_head_share=np.round(np.mean(d_out),3),changed_frac_fig=np.round(np.mean(d_in),3))
json.dump(res,open(f'{out}/metrics2.json','w'),default=float,indent=1)
print(json.dumps(res,default=float,indent=1))
