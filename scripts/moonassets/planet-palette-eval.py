import sys,json,itertools,importlib.util,numpy as np
spec=importlib.util.spec_from_file_location('pcl',__file__.rsplit('/',1)[0]+'/planet-color-lib.py');P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
PL=['jupiter','saturn','mercury','venus','mars','uranus','neptune','pluto']
pal=json.load(open(sys.argv[1]))
for n,p in pal.items():
    out=[]
    for k in ['normal','protan','deutan','tritan']:
        c={i:P.sim(P.hex2rgb(p[i]),k) for i in PL};d=sorted((float(P.de2000(c[a],c[b])),a,b) for a,b in itertools.combinations(PL,2))
        out.append(f"{k} min {d[0][0]:.1f} ({d[0][1]}-{d[0][2]}), 2nd {d[1][0]:.1f} ({d[1][1]}-{d[1][2]})")
    print(n);[print('  ',o) for o in out]
