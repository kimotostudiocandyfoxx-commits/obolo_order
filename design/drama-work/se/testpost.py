import pickle,numpy as np,sys,time
S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
sys.path.insert(0,S+'/se'); import post
for b,f in [('mk10/build_p1_wide_v3.py','segs_build_p1_wide_v3.py.pkl'),('mk9/build_p2_wide_v3.py','segs_build_p2_wide_v3.py.pkl')]:
    t=time.time(); segs=pickle.load(open(S+'/'+f,'rb')); src=open(S+'/'+b).read()
    code=src[src.index('# --- v7 post'):src.index('mix = np.clip')]
    VD=segs[-1]['t']+segs[-1]['dur']; SR=44100; mix=np.zeros(int(VD*SR)+SR,np.float32)
    ns=dict(np=np,S=S,SR=SR,segs=segs,mix=mix,POST=post)
    exec(code,ns); print(b,'ok',round(VD,1),'peak',round(float(np.abs(mix).max()),3),round(time.time()-t,1),'s')
    print(' '.join(f"{k}={ns[k]:.1f}" for k in ['r0','r1','r2','r3','c0','c1','g0','g1','e0','e1','n0','n1','a0','a1','t0','t1','d0','d1'] if k in ns))
    np.save(S+f'/se/t7/post_{b[:4]}.npy',mix)
