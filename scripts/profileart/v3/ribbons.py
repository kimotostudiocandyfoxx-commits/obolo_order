# uses lib.py beside it
# remove the loose trim ribbons that hang free in front of the robe opening (geometry only): ribbons.py in.glb out.glb [ycut]
import sys; from lib import *
g=read(sys.argv[1]); P=norm(g); I=g['I']; w,n=weld(P); WI=w[I]; WP=np.zeros((n,3)); WP[w]=P
import os
MINH=float(os.environ.get('MINH','.08'))
def find(cut):
    y=WP[:,1][WI]; sel=np.where(y.min(1)<cut)[0]; keep=sel[(y[sel]<cut).all(1)]
    c=comps(WI[keep],n); res=[]
    lab=c[WI[keep][:,0]]
    for l in np.unique(lab):
        t=keep[lab==l]; q=WP[np.unique(WI[t])]; e=np.ptp(q,0); hw=[]
        for yy in np.arange(q[:,1].min()+.25*min(.08,e[1]),cut-.25*min(.08,e[1])+1e-9,min(.04,e[1]/3)):
            s=sect(WP,WI[t],yy)
            if s: a=np.array([x[1] for x in s]+[x[2] for x in s]); hw.append(np.ptp(a,0).max())
        if e[1]>MINH and q[:,2].mean()>.08 and np.ptp(q[:,0])<.1 and hw and max(hw)<.03 and q[:,2].mean()>0: res.append((t,e,q.mean(0),max(hw)))
    return res
cuts=[float(sys.argv[3])] if len(sys.argv)>3 else np.arange(.56,.3,-.004)
P0=g['P'].copy(); U0=g['U'].copy(); N0=g['N'].copy(); tot=0
while True:
    best=None
    for c in cuts:
        r=find(c)
        if r: best=(c,r); break
    if not best: break
    c,r=best; t,e,m,h=r[0]; print('cut',round(float(c),3),len(t),e.round(3).tolist(),m.round(3).tolist(),round(float(h),4)); tot+=1
    rv=np.zeros(n,bool); rv[np.unique(WI[t])]=1
    k=rv[WI].sum(1); cross=np.where((k>0)&(k<3))[0]; ring=np.unique(WI[cross][~rv[WI[cross]]]); q=WP[ring].mean(0); raw=np.zeros(3); 
    wraw=np.zeros((n,3)); wraw[w]=P0; raw=wraw[ring].mean(0)
    # collapse every ribbon vertex into the middle of the ring it hangs from: the surface stays closed
    ups=~rv[WI[cross]]; newP=[];newU=[];newN=[];I=I.copy();WI=WI.copy(); capw=n; n+=1; WP=np.vstack([WP,q[None]])
    for j,tt in enumerate(cross):
        src=I[tt][ups[j]][0]; ni=len(P0)+len(newP); newP.append(raw); newU.append(U0[src]); newN.append(N0[src])
        I[tt][~ups[j]]=ni; WI[tt][~ups[j]]=capw
    P0=np.vstack([P0,newP]); U0=np.vstack([U0,newU]); N0=np.vstack([N0,newN]); w=np.concatenate([w,np.full(len(newP),capw)])
    WI[k==3]=0
    ok=(WI[:,0]!=WI[:,1])&(WI[:,1]!=WI[:,2])&(WI[:,2]!=WI[:,0]); I=I[ok]; WI=WI[ok]
print('ribbons',tot,'tris',len(g['I']),'->',len(I)); write(sys.argv[2],P0,N0,U0,I,g['img'])
