import struct,json,numpy as np,io
from PIL import Image
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def read(f):
    b=open(f,'rb').read(); jl=struct.unpack_from('<I',b,12)[0]; j=json.loads(b[20:20+jl]); bo=20+jl; bl=struct.unpack_from('<I',b,bo)[0]; B=b[bo+8:bo+8+bl]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; T=CT[a['componentType']]; n=NC[a['type']]; st=v.get('byteStride') or n*np.dtype(T).itemsize; off=v.get('byteOffset',0)+a.get('byteOffset',0)
        r=np.ndarray((a['count'],n),T,B,off,(st,np.dtype(T).itemsize)).copy()
        if a.get('normalized'): r=r/np.iinfo(T).max
        return r
    p=j['meshes'][0]['primitives'][0]; im=j['images'][0]; v=j['bufferViews'][im['bufferView']]; o=v.get('byteOffset',0)
    return dict(j=j,P=acc(p['attributes']['POSITION']).astype(float),N=acc(p['attributes']['NORMAL']).astype(float) if 'NORMAL' in p['attributes'] else None,U=acc(p['attributes']['TEXCOORD_0']).astype(float),I=acc(p['indices']).reshape(-1,3).astype(int),img=B[o:o+v['byteLength']],nm=len(j['meshes']),acc=acc,prim=p)
def weld(P,q=1e-5):
    k=np.round(P/q).astype(np.int64); u,inv=np.unique(k,axis=0,return_inverse=True); return inv.ravel(),len(u)
def comps(I,n):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e=np.concatenate([I[:,[0,1]],I[:,[1,2]]]); return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)),False)[1]
def norm(g):
    P=g['P']; Q=np.stack([-P[:,2],P[:,1],P[:,0]],1); lo,hi=Q.min(0),Q.max(0); k=1/(hi[1]-lo[1]); return np.stack([(Q[:,0]-(lo[0]+hi[0])/2)*k,(Q[:,1]-lo[1])*k,(Q[:,2]-(lo[2]+hi[2])/2)*k],1)
def sect(P,I,y):
    out=[]
    for t,f in enumerate(I):
        p=P[f]; d=p[:,1]-y
        if d.min()<0<=d.max():
            s=[]
            for a,b in((0,1),(1,2),(2,0)):
                if (d[a]<0)!=(d[b]<0): s.append(p[a]+(p[b]-p[a])*d[a]/(d[a]-d[b]))
            out.append((t,s[0][[0,2]],s[1][[0,2]]))
    return out
def write(f,P,N,U,I,img,mime='image/jpeg',extras=None):
    ch=[];views=[];acc=[];off=0
    def add(a,ty,ct,tg,mm=False):
        nonlocal off
        b=a.tobytes(); b+=b'\0'*(-len(b)%4); views.append(dict(buffer=0,byteOffset=off,byteLength=len(b),**({'target':tg} if tg else {}))); ch.append(b); off+=len(b)
        if ty: 
            d=dict(bufferView=len(views)-1,componentType=ct,count=a.size//NC[ty],type=ty)
            if mm: d['min']=a.min(0).tolist(); d['max']=a.max(0).tolist()
            acc.append(d)
    add(P.astype('<f4'),'VEC3',5126,34962,True); add(N.astype('<f4'),'VEC3',5126,34962); add(U.astype('<f4'),'VEC2',5126,34962); add(I.ravel().astype('<u4'),'SCALAR',5125,34963); add(np.frombuffer(img,np.uint8),None,0,0)
    views[-1]['byteLength']=len(img)
    j=dict(asset=dict(version='2.0'),accessors=acc,bufferViews=views,images=[dict(mimeType=mime,bufferView=4)],textures=[dict(source=0)],materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0),**({'extras':extras} if extras else {}))],meshes=[dict(primitives=[dict(attributes=dict(POSITION=0,NORMAL=1,TEXCOORD_0=2),indices=3,material=0)])],nodes=[dict(mesh=0)],scenes=[dict(nodes=[0])],scene=0,buffers=[dict(byteLength=off)])
    jb=json.dumps(j).encode(); jb+=b' '*(-len(jb)%4); B=b''.join(ch)
    open(f,'wb').write(struct.pack('<III',0x46546c67,2,28+len(jb)+len(B))+struct.pack('<II',len(jb),0x4e4f534a)+jb+struct.pack('<II',len(B),0x4e4942)+B)
