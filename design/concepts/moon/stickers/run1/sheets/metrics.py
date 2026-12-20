import numpy as np, json
from PIL import Image, ImageFilter
D='/tmp/claude-0/wt-stickers/design/concepts/moon/stickers/run1'
OR='/tmp/claude-0/wt-stickers/apps/web/public/lab/chibi2d'
E=['neutral','happy','laugh','surprised','sad','angry','shy','thinking']
def ld(p):
    im=Image.open(p).convert('RGBA')
    if im.size!=(512,768): im=im.resize((512,768))
    return np.array(im).astype(float)
def bbox(a):
    m=a[...,3]>128; ys,xs=np.where(m); return xs.min(),ys.min(),xs.max(),ys.max(),m
def robe(a):
    r,g,b,al=[a[...,i] for i in range(4)]
    m=(al>200)&(r>1.5*g)&(r>1.5*b)&(r>90); return m
def hist(a,m):
    px=a[m][:,:3]/255; mx=px.max(1);mn=px.min(1);d=mx-mn+1e-6
    r,g,b=px.T; h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60
    hh=np.histogram(h,bins=12,range=(0,360))[0]/max(1,len(h))
    return hh, px.mean(0)*255, (d/(mx+1e-6)).mean()
res=[]
for f in ['e01','e03','e07']:
    o=ld(f'{OR}/{f}.webp'); ox0,oy0,ox1,oy1,om=bbox(o); oh=oy1-oy0; ow=ox1-ox0
    ohh,omean,osat=hist(o,robe(o)); 
    # head band = top 37% of original figure
    hb=int(oy0+0.37*oh)
    for e in E:
        for m in 'co':
            for sfx in (['','.s2'] if (f=='e01' and m=='c') else ['']):
                id=f'{f}-{e}-{m}{sfx}'
                a=ld(f'{D}/key/{id}.webp'); x0,y0,x1,y1,sm=bbox(a)
                rm=robe(a); hh,mean,sat=hist(a,rm) if rm.sum()>500 else (ohh,omean,osat)
                top=sm[:hb]; otop=om[:hb]
                res.append(dict(id=id,f=f,e=e,m=m,sfx=sfx,h_ratio=(y1-y0)/oh,w_ratio=(x1-x0)/ow,top_drift=int(y0-oy0),cx_drift=float((x0+x1)/2-(ox0+ox1)/2),
                  headIoU=float((top&otop).sum()/max(1,(top|otop).sum())),
                  robe_hist_l1=float(np.abs(hh-ohh).sum()),robe_rgb_dist=float(np.linalg.norm(mean-omean)),robe_sat_d=float(sat-osat),robe_frac=float(rm.sum()/max(1,robe(o).sum()))))
# pair diffs
pairs=[]
for f in ['e01','e03','e07']:
    o=ld(f'{OR}/{f}.webp'); ox0,oy0,ox1,oy1,om=bbox(o); oh=oy1-oy0
    for e in E:
        for sfx in ['']:
            c=ld(f'{D}/key/{f}-{e}-c.webp'); op=ld(f'{D}/key/{f}-{e}-o.webp')
            bg=np.array([196,198,212.])
            def comp(a): al=a[...,3:4]/255; return a[...,:3]*al+bg*(1-al)
            d=np.abs(comp(c)-comp(op)).sum(2)
            ch=d>90
            ys,xs=np.where(c[...,3]>128); y0,y1=ys.min(),ys.max()
            H=y1-y0
            # face zone: rows 0.17-0.38 of figure height (eyes..chin), mouth zone 0.26-0.38 
            fz=np.zeros_like(ch); fz[int(y0+.12*H):int(y0+.40*H),:]=True
            mz=np.zeros_like(ch); mz[int(y0+.24*H):int(y0+.40*H),:]=True
            tot=ch.sum()
            sil=((c[...,3]>128)&(op[...,3]>128)).sum()/max(1,((c[...,3]>128)|(op[...,3]>128)).sum())
            pairs.append(dict(f=f,e=e,changed_px=int(tot),changed_frac_fig=float(tot/(c[...,3]>128).sum()),in_mouthzone=float((ch&mz).sum()/max(1,tot)),in_head=float((ch&fz).sum()/max(1,tot)),below_head=float(ch[int(y0+.40*H):].sum()/max(1,tot)),sil_iou=float(sil)))
json.dump(dict(res=res,pairs=pairs),open('/tmp/claude-0/stickers/metrics.json','w'))
import collections
print('== per friend (closed, seed1): mean / min..max')
for f in ['e01','e03','e07']:
    r=[x for x in res if x['f']==f and x['m']=='c' and not x['sfx']]
    for k in ['h_ratio','w_ratio','headIoU','robe_hist_l1','robe_rgb_dist','robe_sat_d','top_drift']:
        v=np.array([x[k] for x in r]); print(f,k,round(v.mean(),3),round(v.min(),3),round(v.max(),3))
print('== open vs closed (all friends)')
for f in ['e01','e03','e07']:
    r=[x for x in res if x['f']==f and x['m']=='o']; print(f,'open headIoU',round(np.mean([x['headIoU'] for x in r]),3),'h_ratio',round(np.mean([x['h_ratio'] for x in r]),3))
print('== pair diff')
for f in ['e01','e03','e07']:
    for k in ['changed_frac_fig','in_mouthzone','in_head','below_head','sil_iou']:
        v=np.array([p[k] for p in pairs if p['f']==f]); print(f,k,round(v.mean(),3),round(v.min(),3),round(v.max(),3))
for p in pairs: print(p['f'],p['e'],round(p['changed_frac_fig'],3),round(p['in_mouthzone'],2),round(p['below_head'],2),round(p['sil_iou'],3))
# seed consistency
print('== seed s1 vs s2 (e01 closed)')
for e in E:
    a=ld(f'{D}/key/e01-{e}-c.webp');b=ld(f'{D}/key/e01-{e}-c.s2.webp')
    sa=a[...,3]>128;sb=b[...,3]>128
    bg=np.array([196,198,212.]);cmp=lambda x:x[...,:3]*(x[...,3:4]/255)+bg*(1-x[...,3:4]/255)
    print(e,'silIoU',round((sa&sb).sum()/(sa|sb).sum(),3),'meanabs',round(np.abs(cmp(a)-cmp(b)).mean(),1))
