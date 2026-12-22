"""search a hue-spread soft palette: maximise the smallest pairwise CIEDE2000 (normal + colour-vision deficiencies) inside the soft OKLCH range and per-planet hue windows"""
import importlib.util,itertools,numpy as np,json
spec=importlib.util.spec_from_file_location('pcl','scripts/moonassets/planet-color-lib.py');P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
PL=['jupiter','saturn','mercury','venus','mars','uranus','neptune','pluto']
HW={'jupiter':(115,150),'saturn':(85,105),'mercury':(180,215),'venus':(45,70),'mars':(0,25),'uranus':(228,250),'neptune':(262,288),'pluto':(305,340)}
def to_rgb(L,C,h):
    for c in np.linspace(C,0,40):
        rgb=P.oklab2rgb(np.array([L,c*np.cos(np.radians(h)),c*np.sin(np.radians(h))]))
        if (rgb>=-0.001).all() and (rgb<=1.001).all(): return np.clip(rgb,0,1)
    return np.clip(rgb,0,1)
def score(p):
    cols=[to_rgb(*p[i]) for i in PL];s=[]
    for k in ['normal','protan','deutan','tritan']:
        c=[P.sim(x,k) for x in cols];s.append(min(float(P.de2000(a,b)) for a,b in itertools.combinations(c,2)))
    return s[0]+0.6*min(s[1:])+0.2*np.mean(s[1:]),s
if __name__=='__main__':
    rng=np.random.default_rng(7);best=None
    for rs in range(6):
        p={i:[rng.uniform(.72,.88),rng.uniform(.07,.12),rng.uniform(*HW[i])] for i in PL};f,_=score(p)
        T=3.0
        for it in range(2500):
            q={i:list(v) for i,v in p.items()};i=PL[rng.integers(8)];q[i][0]=np.clip(q[i][0]+rng.normal(0,.03),.72,.88);q[i][1]=np.clip(q[i][1]+rng.normal(0,.01),.07,.115);q[i][2]=np.clip(q[i][2]+rng.normal(0,5),*HW[i])
            g,_=score(q)
            if g>f or rng.random()<np.exp((g-f)/T): p,f=q,g
            T=max(.05,T*.998)
        if best is None or f>best[0]: best=(f,p)
    f,p=best;print(f,score(p)[1])
    print({i:P.rgb2hex(to_rgb(*p[i])) for i in PL})
