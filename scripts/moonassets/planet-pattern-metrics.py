"""distinctness of the pattern mock-ups: mean body colour of each mock-up, pairwise CIEDE2000 (normal + CVD), all-P1/P2/P3 sets and the best mixes.  usage: python3 planet-pattern-metrics.py <planet-discs dir>"""
import sys,json,itertools,importlib.util,numpy as np
from PIL import Image
here=__file__.rsplit('/',1)[0]
spec=importlib.util.spec_from_file_location('pcl',here+'/planet-color-lib.py');P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
D=sys.argv[1]
PL=['moon','jupiter','mercury','venus','mars','saturn','uranus','neptune','pluto']
def rep(path):
    a=np.asarray(Image.open(path).convert('RGBA')).astype(float)/255;H=a.shape[0];yy,xx=np.mgrid[0:H,0:H]
    m=(a[...,3]>.98)&(np.hypot(xx-H/2,yy-H/2)<0.32*H);return P.rgb2hex(P.oklab2rgb(P.rgb2oklab(a[...,:3][m]).mean(0)))
R={}
for pl in PL:
    R[pl]={}
    for pn in (['now','P1','P2','P3'] if pl!='jupiter' else ['now','J2']):
        R[pl][pn]=rep(f'{D}/patterns/{pl}-{pn}.png')
R['jupiter']['P1']=R['jupiter']['P2']=R['jupiter']['P3']=R['jupiter']['J2']
json.dump(R,open(f'{D}/analysis/pattern-mean-colours.json','w'),indent=1)
def stats(sel):
    out={}
    for k in ['normal','protan','deutan','tritan']:
        c={p:P.sim(P.hex2rgb(sel[p]),k) for p in PL}
        d=sorted((float(P.de2000(c[a],c[b])),a,b) for a,b in itertools.combinations(PL,2));out[k]=d[:3]
    return out
def score(sel):
    s=stats(sel);return s['normal'][0][0]+0.5*min(s[k][0][0] for k in ('protan','deutan','tritan')),s
res={}
for name in ['now','P1','P2','P3']:
    sel={p:R[p][name] for p in PL};sc,s=score(sel);res[name]={k:[(round(d,1),a,b) for d,a,b in v] for k,v in s.items()}
    print(name,'normal',res[name]['normal'],'| protan',res[name]['protan'][:2],'| deutan',res[name]['deutan'][:2],'| tritan',res[name]['tritan'][:2])
best=[]
for combo in itertools.product(['P1','P2','P3'],repeat=7):
    pick=dict(zip(['mercury','venus','mars','saturn','uranus','neptune','pluto'],combo));sel={p:R[p][pick[p]] if p in pick else (R[p]['now'] if p=='moon' else R[p]['P1']) for p in PL}
    sc,s=score(sel);best.append((sc,combo,s['normal'][0]))
best.sort(reverse=True)
for sc,c,n in best[:8]:print(round(sc,1),c,'closest normal',(round(n[0],1),n[1],n[2]))
json.dump({'sets':res,'bestMixes':[[round(sc,1),list(c),[round(n[0],1),n[1],n[2]]] for sc,c,n in best[:20]]},open(f'{D}/analysis/pattern-set-metrics.json','w'),indent=1)
