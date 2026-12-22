"""A. analyse the planet colours: dominant disc colours, tokens, pairwise distances, CVD. usage: python3 planet-color-analysis.py <repo root> <out dir>"""
import sys,json,importlib.util,itertools,numpy as np
from PIL import Image
here=__file__.rsplit('/',1)[0]
spec=importlib.util.spec_from_file_location('pcl',here+'/planet-color-lib.py');P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
root,out=sys.argv[1],sys.argv[2]
PL=['jupiter','saturn','mercury','venus','mars','uranus','neptune','pluto']
TOK={'jupiter':'#A9D18E','saturn':'#F2CF7A','mercury':'#8FD3C0','venus':'#F2A58E','mars':'#E58A97','uranus':'#8FB8E8','neptune':'#7A8BD4','pluto':'#B7A0E0'}
BANDS={'jupiter':['#f6e6d2','#efcfae','#f7e8d6','#e9c09e','#f4e1ca','#e2b494','#f3e2cd','#ecc7a6','#f7eadb'],'saturn':['#f6e7c4','#ead39c','#f3dfb3','#e2c587','#f5e6c2','#dcbd80'],'mercury':['#e8f6ff','#c9e9f7','#f6e3ef','#bfe3f0','#e9f4fb','#cfe0f6','#f3e6f3'],'venus':['#fde6cf','#f7d2b0','#fbe0c4','#f2c59f','#fae0c6'],'pluto':['#ece5f5','#d9cfee','#e7dff4','#cbbfe6','#eee8f7'],'mars':['#f8c9a8','#eea883','#f6bd98','#e69a76','#f4c3a2'],'uranus':['#d6f4ee','#bfeae2','#d0f2ec','#b2e2da','#dcf6f1'],'neptune':['#cfdcf6','#b3c7f0','#c6d6f5','#a4bbea','#d3e0f8']}
# disc body: centre/radius in the 256 px art (rings, orbit lines, tiny moons and the dark outline are excluded)
BODY={'jupiter':(125,128,78),'saturn':(118,110,46),'mercury':(125,128,78),'venus':(125,128,78),'mars':(125,128,78),'uranus':(125,122,62),'neptune':(125,128,78),'pluto':(125,128,78),'moon':(125,128,78)}
def dom(id):
    im=np.asarray(Image.open(f'{root}/apps/web/public/ui/planets/wc/{id}-256.webp').convert('RGBA')).astype(float)/255
    cx,cy,r=BODY[id];yy,xx=np.mgrid[0:256,0:256];m=((xx-cx)**2+(yy-cy)**2<(r*0.8)**2)&(im[...,3]>0.98)
    px=im[...,:3][m];lab=P.rgb2oklab(px)
    # 3-cluster k-means in OKLab, the biggest cluster = dominant, median = overall
    rng=np.random.default_rng(1);cen=lab[rng.choice(len(lab),3,replace=False)]
    for _ in range(25):
        lbl=np.argmin(((lab[:,None]-cen[None])**2).sum(-1),1);cen=np.array([lab[lbl==k].mean(0) if (lbl==k).any() else cen[k] for k in range(3)])
    cnt=np.bincount(lbl,minlength=3);k=np.argmax(cnt)
    return P.rgb2hex(P.oklab2rgb(np.median(lab,0))),P.rgb2hex(P.oklab2rgb(cen[k])),[(P.rgb2hex(P.oklab2rgb(cen[j])),round(cnt[j]/len(lab),2)) for j in np.argsort(-cnt)]
res={}
for id in PL+['moon']:
    med,dm,cl=dom(id);res[id]={'median':med,'dominant':dm,'clusters':cl}
    if id in BANDS: res[id]['bandMean']=P.rgb2hex(np.mean([P.hex2rgb(b) for b in BANDS[id]],0))
    if id in TOK: res[id]['token']=TOK[id]
json.dump(res,open(out+'/current-colours.json','w'),indent=1)
def matrix(hexes,kind):
    c=[P.sim(P.hex2rgb(hexes[i]),kind) for i in PL];return np.array([[float(P.de2000(a,b)) for b in c] for a in c])
rep={}
for src in ['median','token']:
    hexes={i:(res[i]['median'] if src=='median' else TOK[i]) for i in PL}
    rep[src]={k:matrix(hexes,k).round(1).tolist() for k in ['normal','protan','deutan','tritan']}
    rep[src]['hexes']=hexes
json.dump(rep,open(out+'/current-distances.json','w'),indent=1)
for src in rep:
    print('==',src)
    for k in ['normal','protan','deutan','tritan']:
        M=np.array(rep[src][k]);pairs=sorted([(M[i,j],PL[i],PL[j]) for i,j in itertools.combinations(range(8),2)])[:6]
        print(k,'min',', '.join(f'{a}-{b}:{d:.1f}' for d,a,b in pairs))
print(json.dumps({i:(res[i]['median'],res[i]['dominant'],res[i].get('bandMean')) for i in res}))
